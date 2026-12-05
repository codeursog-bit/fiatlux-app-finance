"use client";

import { useEffect, useState } from "react";
import type { Table } from "dexie";
import {
  isSyncAuthenticated,
  markServerSessionExpired,
} from "@/src/lib/auth-client";
import { db, getMeta, getOrCreateClientOriginId, setMeta } from "@/src/lib/db";
import { affectationsRepo } from "@/src/lib/repositories/affectations";
import type { AnyEntity, OutboxEntry, SyncChangeEnvelope, SyncTableName } from "@/src/lib/types";

export type SyncStateKind =
  | "offline"
  | "syncing"
  | "synced"
  | "error"
  | "paused_auth"
  | "local_only";

export interface SyncRuntimeState {
  state: SyncStateKind;
  lastSyncAt: string | null;
  lastError: string | null;
  instanceMismatch: boolean;
  pendingServerInstanceId: string | null;
}

interface PullPage {
  seq: number;
  hasMore?: boolean;
  instanceId: string;
  changes: SyncChangeEnvelope[];
}

/** Taille maximale (en caractères) d'un lot envoyé, pour rester sous les limites des hébergeurs. */
const MAX_BATCH_CHARS = 1_000_000;

const listeners = new Set<() => void>();
let currentState: SyncRuntimeState = {
  state: typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "local_only",
  lastSyncAt: null,
  lastError: null,
  instanceMismatch: false,
  pendingServerInstanceId: null,
};

let syncingInFlight = false;
let backoffMs = 5_000;
let nextRetryAt = 0;
let initialized = false;

function emit() {
  for (const fn of listeners) fn();
}

function updateState(patch: Partial<SyncRuntimeState>) {
  currentState = { ...currentState, ...patch };
  emit();
}

function getDexieTable(name: SyncTableName): Table<AnyEntity, string> {
  switch (name) {
    case "motos":
      return db.motos as unknown as Table<AnyEntity, string>;
    case "chauffeurs":
      return db.chauffeurs as unknown as Table<AnyEntity, string>;
    case "affectations":
      return db.affectations as unknown as Table<AnyEntity, string>;
    case "recettes":
      return db.recettes as unknown as Table<AnyEntity, string>;
    case "depenses":
      return db.depenses as unknown as Table<AnyEntity, string>;
    case "pannes":
      return db.pannes as unknown as Table<AnyEntity, string>;
    case "paiementsChauffeur":
      return db.paiementsChauffeur as unknown as Table<AnyEntity, string>;
    case "fondsMouvements":
      return db.fondsMouvements as unknown as Table<AnyEntity, string>;
  }
}

export async function enqueueAllLocalRecordsForResync(): Promise<number> {
  const tables: SyncTableName[] = [
    "motos",
    "chauffeurs",
    "affectations",
    "recettes",
    "depenses",
    "pannes",
    "paiementsChauffeur",
    "fondsMouvements",
  ];
  const now = new Date().toISOString();
  let total = 0;

  await db.transaction(
    "rw",
    [
      db.motos,
      db.chauffeurs,
      db.affectations,
      db.recettes,
      db.depenses,
      db.pannes,
      db.paiementsChauffeur,
      db.fondsMouvements,
      db.outbox,
      db.quarantine,
    ],
    async () => {
      await db.outbox.clear();
      await db.quarantine.clear();
      for (const tableName of tables) {
        const tbl = getDexieTable(tableName);
        const rows = await tbl.toArray();
        for (const row of rows) {
          const pendingRow: AnyEntity = { ...row, syncStatus: "pending" };
          await tbl.put(pendingRow);
          await db.outbox.add({
            table: tableName,
            recordId: row.id,
            operation: row.deletedAt ? "delete" : "update",
            payload: pendingRow,
            tentative: 0,
            lastError: null,
            createdAt: now,
          });
          total++;
        }
      }
    }
  );

  await setMeta("serverSeq", 0);
  await setMeta("serverInstanceId", null);
  updateState({ instanceMismatch: false, pendingServerInstanceId: null });
  return total;
}

export async function syncNow(options?: {
  manual?: boolean;
  acceptNewServerInstance?: boolean;
}): Promise<{ ok: boolean; pushed: number; pulled: number }> {
  if (typeof window === "undefined") {
    return { ok: false, pushed: 0, pulled: 0 };
  }

  if (!navigator.onLine) {
    updateState({ state: "offline" });
    return { ok: false, pushed: 0, pulled: 0 };
  }

  if (await getMeta<boolean>("demoMode", false)) {
    // Les données de test ne doivent jamais partir vers le serveur.
    updateState({ state: "local_only" });
    return { ok: false, pushed: 0, pulled: 0 };
  }

  const authed = await isSyncAuthenticated();
  if (!authed) {
    const profile = await getMeta<{ mode?: string } | null>("authProfile", null);
    updateState({
      state: profile?.mode === "server" ? "paused_auth" : "local_only",
    });
    return { ok: false, pushed: 0, pulled: 0 };
  }

  if (!options?.manual && nextRetryAt > Date.now()) {
    return { ok: false, pushed: 0, pulled: 0 };
  }

  if (syncingInFlight) {
    return { ok: false, pushed: 0, pulled: 0 };
  }

  syncingInFlight = true;
  updateState({ state: "syncing", lastError: null });

  let pushed = 0;
  let pulled = 0;

  try {
    const origin = await getOrCreateClientOriginId();

    // 1. Check server instanceId before pushing if we already synced before
    let storedSeq = await getMeta<number>("serverSeq", 0);
    const storedInstanceId = await getMeta<string | null>(
      "serverInstanceId",
      null
    );

    const probeRes = await fetch(`/api/sync/pull?since=${storedSeq}`, {
      method: "GET",
      credentials: "same-origin",
    });

    if (probeRes.status === 401) {
      await markServerSessionExpired();
      updateState({
        state: "paused_auth",
        lastError: "Session expirée. Reconnectez-vous pour reprendre la synchronisation.",
      });
      return { ok: false, pushed: 0, pulled: 0 };
    }

    if (!probeRes.ok) {
      throw new Error(`Erreur serveur (${probeRes.status})`);
    }

    const probeData = (await probeRes.json()) as PullPage;

    if (
      storedInstanceId &&
      probeData.instanceId !== storedInstanceId &&
      !options?.acceptNewServerInstance
    ) {
      updateState({
        state: "error",
        instanceMismatch: true,
        pendingServerInstanceId: probeData.instanceId,
        lastError:
          "Le serveur a changé d'identifiant (base réinitialisée). Confirmez la resynchronisation complète dans Paramètres.",
      });
      return { ok: false, pushed: 0, pulled: 0 };
    }

    if (options?.acceptNewServerInstance) {
      await setMeta("serverInstanceId", probeData.instanceId);
      storedSeq = 0;
    } else if (!storedInstanceId) {
      await setMeta("serverInstanceId", probeData.instanceId);
    }

    // 2. Envoi de la file, par lots limités en nombre et en taille
    while (true) {
      const candidates: OutboxEntry[] = await db.outbox
        .orderBy("id")
        .limit(50)
        .toArray();
      if (candidates.length === 0) break;

      const batch: OutboxEntry[] = [];
      let size = 0;
      for (const entry of candidates) {
        const entrySize = JSON.stringify(entry.payload).length;
        if (batch.length > 0 && size + entrySize > MAX_BATCH_CHARS) break;
        batch.push(entry);
        size += entrySize;
      }

      const changes = batch.map((entry) => ({
        table: entry.table,
        record: entry.payload,
      })) as SyncChangeEnvelope[];

      const pushRes = await fetch("/api/sync/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ origin, changes }),
      });

      if (pushRes.status === 401) {
        await markServerSessionExpired();
        updateState({
          state: "paused_auth",
          lastError: "Session expirée. Outbox conservée en sécurité.",
        });
        return { ok: false, pushed, pulled };
      }

      if (!pushRes.ok) {
        const errPayload = (await pushRes.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errPayload.error || `Échec push (${pushRes.status})`);
      }

      const pushData = (await pushRes.json().catch(() => ({}))) as {
        rejected?: Array<{ table: string | null; id: string | null; error: string }>;
      };
      const rejectedByKey = new Map<string, string>();
      for (const r of pushData.rejected ?? []) {
        if (r.table && r.id) rejectedByKey.set(`${r.table}:${r.id}`, r.error);
      }

      // Entrées acquittées : retirées de la file. Entrées refusées : mises en quarantaine
      // (elles ne bloquent plus le reste et restent visibles dans Paramètres).
      await db.transaction(
        "rw",
        [
          db.motos,
          db.chauffeurs,
          db.affectations,
          db.recettes,
          db.depenses,
          db.pannes,
          db.paiementsChauffeur,
          db.fondsMouvements,
          db.outbox,
          db.quarantine,
        ],
        async () => {
          for (const item of batch) {
            if (item.id !== undefined) {
              await db.outbox.delete(item.id);
            }
            const refusal = rejectedByKey.get(`${item.table}:${item.recordId}`);
            if (refusal) {
              await db.quarantine.where("recordId").equals(item.recordId).delete();
              await db.quarantine.add({
                table: item.table,
                recordId: item.recordId,
                payload: item.payload,
                error: refusal,
                createdAt: new Date().toISOString(),
              });
              continue;
            }
            await db.quarantine.where("recordId").equals(item.recordId).delete();
            const tbl = getDexieTable(item.table);
            const current = await tbl.get(item.recordId);
            if (current && current.updatedAt === item.payload.updatedAt) {
              await tbl.update(item.recordId, { syncStatus: "synced" });
            }
          }
        }
      );

      pushed += batch.length - rejectedByKey.size;
    }

    // 3. Réception des changements du serveur (page par page)
    let cursor = storedSeq;
    let nextPage: PullPage | null = options?.acceptNewServerInstance ? null : probeData;

    while (true) {
      let data: PullPage;

      if (nextPage) {
        data = nextPage;
        nextPage = null;
      } else {
        const pullRes = await fetch(`/api/sync/pull?since=${cursor}`, {
          method: "GET",
          credentials: "same-origin",
        });
        if (pullRes.status === 401) {
          await markServerSessionExpired();
          updateState({
            state: "paused_auth",
            lastError: "Session expirée pendant le tirage.",
          });
          return { ok: false, pushed, pulled };
        }
        if (!pullRes.ok) {
          throw new Error(`Erreur pull (${pullRes.status})`);
        }
        data = (await pullRes.json()) as PullPage;
      }

      if (data.changes.length > 0) {
        await db.transaction(
          "rw",
          [
            db.motos,
            db.chauffeurs,
            db.affectations,
            db.recettes,
            db.depenses,
            db.pannes,
            db.paiementsChauffeur,
            db.fondsMouvements,
          ],
          async () => {
            for (const ch of data.changes) {
              const tbl = getDexieTable(ch.table);
              const existing = await tbl.get(ch.record.id);
              const incoming: AnyEntity = {
                ...ch.record,
                syncStatus: "synced",
              };

              if (!existing) {
                await tbl.put(incoming);
                pulled++;
                continue;
              }

              // Ne pas écraser une modification locale plus récente
              const existingTime = Date.parse(existing.updatedAt);
              const incomingTime = Date.parse(incoming.updatedAt);
              if (existing.syncStatus === "pending" && existingTime > incomingTime) {
                continue;
              }

              if (incomingTime >= existingTime) {
                await tbl.put(incoming);
                pulled++;
              }
            }
          }
        );
      }

      cursor = Math.max(cursor, data.seq);
      if (!data.hasMore) break;
    }

    if (pulled > 0) {
      try {
        await affectationsRepo.repairActiveConflicts();
      } catch (repairError) {
        console.warn("[sync] réparation des affectations impossible :", repairError);
      }
    }

    const syncIso = new Date().toISOString();
    await setMeta("serverSeq", cursor);
    await setMeta("lastSyncAt", syncIso);

    backoffMs = 5_000;
    nextRetryAt = 0;

    updateState({
      state: "synced",
      lastSyncAt: syncIso,
      lastError: null,
      instanceMismatch: false,
      pendingServerInstanceId: null,
    });

    return { ok: true, pushed, pulled };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erreur réseau pendant la synchronisation.";
    nextRetryAt = Date.now() + backoffMs;
    backoffMs = Math.min(backoffMs * 2, 120_000);

    updateState({
      state: navigator.onLine ? "error" : "offline",
      lastError: message,
    });
    return { ok: false, pushed, pulled };
  } finally {
    syncingInFlight = false;
  }
}

export function initSyncEngine(): () => void {
  if (typeof window === "undefined" || initialized) {
    return () => {};
  }
  initialized = true;

  void getMeta<string | null>("lastSyncAt", null).then((lastSyncAt) => {
    void isSyncAuthenticated().then((authed) => {
      updateState({
        lastSyncAt,
        state: !navigator.onLine
          ? "offline"
          : authed
          ? "synced"
          : "local_only",
      });
    });
  });

  const handleOnline = () => {
    backoffMs = 5_000;
    nextRetryAt = 0;
    void syncNow();
  };

  const handleOffline = () => {
    updateState({ state: "offline" });
  };

  const handleVisibility = () => {
    if (document.visibilityState === "visible" && navigator.onLine) {
      void syncNow();
    }
  };

  window.addEventListener("online", handleOnline);
  window.addEventListener("offline", handleOffline);
  document.addEventListener("visibilitychange", handleVisibility);

  const timer = window.setInterval(() => {
    if (navigator.onLine) {
      void syncNow();
    }
  }, 60_000);

  return () => {
    initialized = false;
    window.removeEventListener("online", handleOnline);
    window.removeEventListener("offline", handleOffline);
    document.removeEventListener("visibilitychange", handleVisibility);
    window.clearInterval(timer);
  };
}

export function useSyncEngineStatus(): SyncRuntimeState {
  const [state, setState] = useState<SyncRuntimeState>(currentState);

  useEffect(() => {
    const sub = () => setState(currentState);
    listeners.add(sub);
    sub();
    return () => {
      listeners.delete(sub);
    };
  }, []);

  return state;
}
