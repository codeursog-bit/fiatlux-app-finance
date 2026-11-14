import { ensureServerInfo, isDatabaseConfigured, prisma } from "@/src/lib/prisma";
import type { SyncChangeEnvelope } from "@/src/lib/types";
import {
  applyChanges,
  collectAllEnvelopes,
  collectChangesSince,
} from "@/src/server/sync/apply";

const PEER_RECORD_ID = "cloud-primary";

export interface PeerSyncStatus {
  configured: boolean;
  role: "local" | "cloud";
  nodeId: string;
  peerUrl: string | null;
  status: "connected" | "unreachable" | "never_synced" | "instance_mismatch" | "cloud_node";
  peerInstanceId: string | null;
  lastPushedSeq: number;
  lastPulledSeq: number;
  pendingLocalChanges: number;
  lastSyncAt: string | null;
  lastError: string | null;
}

const globalWorkerState = globalThis as unknown as {
  __peerSyncRunning?: boolean;
  __peerWorkerIntervalStarted?: boolean;
  __peerBackoffMs?: number;
  __peerNextAllowedAt?: number;
};

export async function getPeerSyncStatus(): Promise<PeerSyncStatus> {
  const role = process.env.NODE_ROLE === "cloud" ? "cloud" : "local";
  const nodeId = process.env.NODE_ID?.trim() || "node-principal";
  const peerUrl = process.env.PEER_URL?.trim() || null;

  if (!isDatabaseConfigured()) {
    return {
      configured: false,
      role,
      nodeId,
      peerUrl,
      status: role === "cloud" ? "cloud_node" : "never_synced",
      peerInstanceId: null,
      lastPushedSeq: 0,
      lastPulledSeq: 0,
      pendingLocalChanges: 0,
      lastSyncAt: null,
      lastError: null,
    };
  }

  await ensureServerInfo();
  const peer = await prisma.syncPeer.findUnique({ where: { id: PEER_RECORD_ID } });
  const peerOriginTag = `peer:${PEER_RECORD_ID}`;

  const pendingLocalChanges = await prisma.change.count({
    where: {
      seq: { gt: peer?.lastPushedSeq ?? 0 },
      origin: { not: peerOriginTag },
    },
  });

  if (role === "cloud" || !peerUrl) {
    return {
      configured: Boolean(peerUrl && process.env.PEER_TOKEN),
      role,
      nodeId,
      peerUrl,
      status: role === "cloud" ? "cloud_node" : "never_synced",
      peerInstanceId: peer?.peerInstanceId ?? null,
      lastPushedSeq: peer?.lastPushedSeq ?? 0,
      lastPulledSeq: peer?.lastPulledSeq ?? 0,
      pendingLocalChanges,
      lastSyncAt: peer?.lastSyncAt ? peer.lastSyncAt.toISOString() : null,
      lastError: peer?.lastError ?? null,
    };
  }

  let status: PeerSyncStatus["status"] = "never_synced";
  if (peer?.lastError?.includes("INSTANCE_MISMATCH:")) {
    status = "instance_mismatch";
  } else if (peer?.lastError) {
    status = "unreachable";
  } else if (peer?.lastSyncAt) {
    status = "connected";
  }

  return {
    configured: Boolean(peerUrl && process.env.PEER_TOKEN),
    role,
    nodeId,
    peerUrl,
    status,
    peerInstanceId: peer?.peerInstanceId ?? null,
    lastPushedSeq: peer?.lastPushedSeq ?? 0,
    lastPulledSeq: peer?.lastPulledSeq ?? 0,
    pendingLocalChanges,
    lastSyncAt: peer?.lastSyncAt ? peer.lastSyncAt.toISOString() : null,
    lastError: peer?.lastError?.replace(/^INSTANCE_MISMATCH:\s*/, "") ?? null,
  };
}

export async function runPeerSyncCycle(options?: {
  forceFullPush?: boolean;
  manual?: boolean;
}): Promise<{
  ok: boolean;
  pushed: number;
  pulled: number;
  error?: string;
  instanceMismatch?: boolean;
}> {
  const role = process.env.NODE_ROLE === "cloud" ? "cloud" : "local";
  const peerUrl = process.env.PEER_URL?.trim().replace(/\/+$/, "");
  const peerToken = process.env.PEER_TOKEN?.trim();
  const nodeId = process.env.NODE_ID?.trim() || "pc-local-01";

  if (!isDatabaseConfigured() || role !== "local" || !peerUrl || !peerToken) {
    return {
      ok: false,
      pushed: 0,
      pulled: 0,
      error: "Synchronisation pair non configurée sur ce nœud.",
    };
  }

  if (!options?.manual && globalWorkerState.__peerNextAllowedAt && Date.now() < globalWorkerState.__peerNextAllowedAt) {
    return { ok: false, pushed: 0, pulled: 0, error: "Backoff en cours" };
  }

  if (globalWorkerState.__peerSyncRunning) {
    return { ok: false, pushed: 0, pulled: 0, error: "Synchronisation déjà en cours" };
  }

  globalWorkerState.__peerSyncRunning = true;

  try {
    await ensureServerInfo();
    let peer = await prisma.syncPeer.findUnique({ where: { id: PEER_RECORD_ID } });
    if (!peer) {
      peer = await prisma.syncPeer.create({
        data: {
          id: PEER_RECORD_ID,
          peerUrl,
        },
      });
    }

    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${peerToken}`,
    };

    // 1. Pull check first to verify peer instanceId & get remote changes
    let pullCursor = options?.forceFullPush ? 0 : peer.lastPulledSeq;
    let pulledCount = 0;
    let remoteInstanceId: string | null = null;
    const peerOriginTag = `peer:${PEER_RECORD_ID}`;

    while (true) {
      const pullRes = await fetch(
        `${peerUrl}/api/peer/pull?since=${pullCursor}&excludeOrigin=${encodeURIComponent(nodeId)}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${peerToken}` },
          signal: AbortSignal.timeout(15_000),
        }
      );

      if (!pullRes.ok) {
        throw new Error(`Le serveur cloud a répondu avec le code ${pullRes.status}`);
      }

      const pullData = (await pullRes.json()) as {
        seq: number;
        hasMore?: boolean;
        instanceId: string;
        nodeId?: string;
        changes: SyncChangeEnvelope[];
      };

      if (pullData.nodeId && pullData.nodeId === nodeId) {
        throw new Error(
          "Le cloud et ce PC ont le même NODE_ID (" +
            nodeId +
            "). Donnez un NODE_ID différent à chaque serveur."
        );
      }

      remoteInstanceId = pullData.instanceId;

      if (
        peer.peerInstanceId &&
        remoteInstanceId !== peer.peerInstanceId &&
        !options?.forceFullPush
      ) {
        const mismatchMsg =
          "INSTANCE_MISMATCH: Le serveur cloud semble avoir été réinitialisé. Confirmez le renvoi complet des données locales.";
        await prisma.syncPeer.update({
          where: { id: PEER_RECORD_ID },
          data: { lastError: mismatchMsg },
        });
        return {
          ok: false,
          pushed: 0,
          pulled: 0,
          instanceMismatch: true,
          error: mismatchMsg.replace(/^INSTANCE_MISMATCH:\s*/, ""),
        };
      }

      if (pullData.changes.length > 0) {
        await applyChanges(pullData.changes, peerOriginTag);
        pulledCount += pullData.changes.length;
      }

      pullCursor = Math.max(pullCursor, pullData.seq);
      if (!pullData.hasMore) break;
    }

    // 2. Push local changes (excluding changes originating from this peer to prevent echo!)
    let pushedCount = 0;
    let nextPushedSeq = peer.lastPushedSeq;

    if (options?.forceFullPush) {
      const allRecords = await collectAllEnvelopes();
      const batchSize = 250;
      for (let i = 0; i < allRecords.length; i += batchSize) {
        const batch = allRecords.slice(i, i + batchSize);
        const pushRes = await fetch(`${peerUrl}/api/peer/push`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            originNodeId: nodeId,
            changes: batch,
          }),
          signal: AbortSignal.timeout(30_000),
        });
        if (!pushRes.ok) {
          throw new Error(`Échec du renvoi complet (${pushRes.status})`);
        }
        pushedCount += batch.length;
      }
      const latest = await prisma.change.findFirst({
        orderBy: { seq: "desc" },
        select: { seq: true },
      });
      nextPushedSeq = latest?.seq ?? nextPushedSeq;
    } else {
      while (true) {
        const outgoing = await collectChangesSince(nextPushedSeq, peerOriginTag);
        const batchSize = 250;
        for (let i = 0; i < outgoing.changes.length; i += batchSize) {
          const batch = outgoing.changes.slice(i, i + batchSize);
          const pushRes = await fetch(`${peerUrl}/api/peer/push`, {
            method: "POST",
            headers,
            body: JSON.stringify({
              originNodeId: nodeId,
              changes: batch,
            }),
            signal: AbortSignal.timeout(20_000),
          });
          if (!pushRes.ok) {
            throw new Error(`Erreur push vers le cloud (${pushRes.status})`);
          }
          const pushData = (await pushRes.json().catch(() => ({}))) as {
            rejected?: Array<{ table: string | null; id: string | null; error: string }>;
          };
          if (pushData.rejected?.length) {
            console.warn(
              `[MotoParc] ${pushData.rejected.length} enregistrement(s) refusé(s) par le cloud :`,
              pushData.rejected.slice(0, 5)
            );
          }
          pushedCount += batch.length;
        }
        nextPushedSeq = Math.max(nextPushedSeq, outgoing.seq);
        if (!outgoing.hasMore) break;
      }
    }

    await prisma.syncPeer.update({
      where: { id: PEER_RECORD_ID },
      data: {
        peerUrl,
        peerInstanceId: remoteInstanceId ?? peer.peerInstanceId,
        lastPushedSeq: nextPushedSeq,
        lastPulledSeq: pullCursor,
        lastSyncAt: new Date(),
        lastError: null,
      },
    });

    globalWorkerState.__peerBackoffMs = 0;
    globalWorkerState.__peerNextAllowedAt = 0;

    return { ok: true, pushed: pushedCount, pulled: pulledCount };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Serveur cloud injoignable";
    const prevBackoff = globalWorkerState.__peerBackoffMs || 60_000;
    const nextBackoff = Math.min(prevBackoff * 2, 15 * 60_000);
    globalWorkerState.__peerBackoffMs = nextBackoff;
    globalWorkerState.__peerNextAllowedAt = Date.now() + nextBackoff;

    try {
      await prisma.syncPeer.upsert({
        where: { id: PEER_RECORD_ID },
        update: { lastError: message, peerUrl },
        create: { id: PEER_RECORD_ID, peerUrl, lastError: message },
      });
    } catch {
      // Ignore secondary DB failure
    }

    return { ok: false, pushed: 0, pulled: 0, error: message };
  } finally {
    globalWorkerState.__peerSyncRunning = false;
  }
}

export function startBackgroundPeerWorker(): void {
  if (globalWorkerState.__peerWorkerIntervalStarted) return;
  if (
    !isDatabaseConfigured() ||
    process.env.NODE_ROLE !== "local" ||
    !process.env.PEER_URL?.trim() ||
    !process.env.PEER_TOKEN?.trim()
  ) {
    return;
  }

  globalWorkerState.__peerWorkerIntervalStarted = true;
  setInterval(() => {
    void runPeerSyncCycle();
  }, 60_000).unref();
}
