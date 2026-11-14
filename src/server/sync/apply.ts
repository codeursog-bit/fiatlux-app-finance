import { ensureServerInfo, prisma } from "@/src/lib/prisma";
import type { SyncChangeEnvelope, SyncTableName } from "@/src/lib/types";
import {
  SYNC_TABLES,
  type Row,
  type TxLike,
  contentKey,
  delegateFor,
  envelopeToData,
  rowToEnvelope,
} from "@/src/server/sync/tables";

export interface ApplyResultItem {
  table: SyncTableName;
  id: string;
  status: "applied" | "skipped_stale" | "already_applied";
}

export interface ApplyChangesSummary {
  results: ApplyResultItem[];
  latestSeq: number;
  instanceId: string;
}

const FIVE_MINUTES_MS = 5 * 60 * 1000;
const PAGE_SIZE = 2000;
/** Verrou applicatif : garantit que les numéros de séquence sont validés dans l'ordre. */
const WRITE_LOCK_KEY = 710_001;

function clampUpdatedAt(rawIso: string, now: Date): Date {
  const parsed = new Date(rawIso);
  if (Number.isNaN(parsed.getTime())) return now;
  return parsed.getTime() - now.getTime() > FIVE_MINUTES_MS ? now : parsed;
}

function parseDateOrNow(rawIso: string, fallback: Date): Date {
  const parsed = new Date(rawIso);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

function parseNullableDate(rawIso: string | null): Date | null {
  if (!rawIso) return null;
  const parsed = new Date(rawIso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Applique des changements dans une transaction déjà ouverte.
 * Règle : la dernière modification (updatedAt) gagne ; à égalité exacte, le contenu
 * le plus grand (ordre canonique) gagne, pour que tous les nœuds convergent.
 */
export async function applyChangesInTx(
  tx: TxLike,
  changes: SyncChangeEnvelope[],
  origin: string,
  now = new Date()
): Promise<{ results: ApplyResultItem[]; latestSeq: number }> {
  if (tx.$executeRawUnsafe) {
    // $executeRaw (et non $queryRaw) : pg_advisory_xact_lock renvoie un type « void »
    // que Prisma ne sait pas lire dans un résultat de requête.
    await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${WRITE_LOCK_KEY})`);
  }

  const results: ApplyResultItem[] = [];
  let latestSeq = 0;

  for (const change of changes) {
    const table = change.table;
    const record = change.record as unknown as Row & {
      id: string;
      createdAt: string;
      updatedAt: string;
      deletedAt: string | null;
    };
    const delegate = delegateFor(tx, table);

    const incomingUpdatedAt = clampUpdatedAt(record.updatedAt, now);
    const incomingCreatedAt = parseDateOrNow(record.createdAt, now);
    const incomingDeletedAt = parseNullableDate(record.deletedAt);

    const existing = await delegate.findUnique({ where: { id: record.id } });

    if (existing) {
      const existingUpdatedAt = existing.updatedAt as Date;
      const existingDeletedAt = (existing.deletedAt as Date | null) ?? null;
      const incomingMs = incomingUpdatedAt.getTime();
      const existingMs = existingUpdatedAt.getTime();

      if (incomingMs < existingMs) {
        results.push({ table, id: record.id, status: "skipped_stale" });
        continue;
      }

      if (incomingMs === existingMs) {
        const incomingKey = contentKey(table, record, incomingDeletedAt);
        const existingKey = contentKey(table, existing, existingDeletedAt);
        if (incomingKey === existingKey) {
          results.push({ table, id: record.id, status: "already_applied" });
          continue;
        }
        if (incomingKey < existingKey) {
          results.push({ table, id: record.id, status: "skipped_stale" });
          continue;
        }
      }

      await delegate.update({
        where: { id: record.id },
        data: envelopeToData(table, record, {
          createdAt: existing.createdAt as Date,
          updatedAt: incomingUpdatedAt,
          deletedAt: incomingDeletedAt,
        }),
      });
    } else {
      await delegate.create({
        data: {
          id: record.id,
          ...envelopeToData(table, record, {
            createdAt: incomingCreatedAt,
            updatedAt: incomingUpdatedAt,
            deletedAt: incomingDeletedAt,
          }),
        },
      });
    }

    const created = await tx.change.create({
      data: { table, recordId: record.id, origin },
    });
    latestSeq = Math.max(latestSeq, created.seq);
    results.push({ table, id: record.id, status: "applied" });
  }

  return { results, latestSeq };
}

export async function applyChanges(
  changes: SyncChangeEnvelope[],
  origin: string
): Promise<ApplyChangesSummary> {
  const info = await ensureServerInfo();
  const now = new Date();

  const outcome = await prisma.$transaction(
    (tx) => applyChangesInTx(tx as unknown as TxLike, changes, origin, now),
    { maxWait: 10_000, timeout: 30_000 }
  );

  return {
    results: outcome.results,
    latestSeq: outcome.latestSeq,
    instanceId: info.instanceId,
  };
}

export interface CollectedChanges {
  seq: number;
  hasMore: boolean;
  instanceId: string;
  nodeId: string;
  changes: SyncChangeEnvelope[];
}

/**
 * Lit les changements après `sinceSeq`. Le curseur retourné vient uniquement des lignes lues
 * (jamais d'un « dernier numéro » lu à part), donc aucune modification ne peut être sautée.
 */
export async function collectChangesInTx(
  tx: TxLike,
  sinceSeq: number,
  excludeOrigin?: string
): Promise<{ seq: number; hasMore: boolean; changes: SyncChangeEnvelope[] }> {
  const rows = await tx.change.findMany({
    where: { seq: { gt: sinceSeq } },
    orderBy: { seq: "asc" },
    take: PAGE_SIZE,
  });

  if (rows.length === 0) {
    return { seq: sinceSeq, hasMore: false, changes: [] };
  }

  const wanted = rows.filter((r) => !excludeOrigin || r.origin !== excludeOrigin);
  const idsByTable = new Map<SyncTableName, Set<string>>();
  for (const row of wanted) {
    const table = row.table as SyncTableName;
    if (!SYNC_TABLES.includes(table)) continue;
    if (!idsByTable.has(table)) idsByTable.set(table, new Set());
    idsByTable.get(table)!.add(row.recordId);
  }

  const changes: SyncChangeEnvelope[] = [];
  for (const table of SYNC_TABLES) {
    const ids = idsByTable.get(table);
    if (!ids || ids.size === 0) continue;
    const found = await delegateFor(tx, table).findMany({
      where: { id: { in: Array.from(ids) } },
    });
    for (const row of found) changes.push(rowToEnvelope(table, row));
  }

  return {
    seq: rows[rows.length - 1].seq,
    hasMore: rows.length === PAGE_SIZE,
    changes,
  };
}

export async function collectChangesSince(
  sinceSeq: number,
  excludeOrigin?: string
): Promise<CollectedChanges> {
  const info = await ensureServerInfo();
  const page = await collectChangesInTx(
    prisma as unknown as TxLike,
    sinceSeq,
    excludeOrigin
  );
  return {
    ...page,
    instanceId: info.instanceId,
    nodeId: info.nodeId,
  };
}

/** Toutes les lignes (suppressions douces incluses), pour un renvoi complet. */
export async function collectAllEnvelopes(): Promise<SyncChangeEnvelope[]> {
  const tx = prisma as unknown as TxLike;
  const out: SyncChangeEnvelope[] = [];
  for (const table of SYNC_TABLES) {
    const rows = await delegateFor(tx, table).findMany({});
    for (const row of rows) out.push(rowToEnvelope(table, row));
  }
  return out;
}