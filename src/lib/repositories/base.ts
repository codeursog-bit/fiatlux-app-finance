import { outboxPut } from "@/src/lib/outbox";
import type { Table } from "dexie";
import { db } from "@/src/lib/db";
import type { AnyEntity, BaseEntity, SyncTableName } from "@/src/lib/types";

export async function txCreate<T extends BaseEntity>(
  tableName: SyncTableName,
  table: Table<T, string>,
  data: Omit<T, keyof BaseEntity>,
  explicitId?: string
): Promise<T> {
  const now = new Date().toISOString();
  const record = {
    ...data,
    id: explicitId ?? crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: "pending",
  } as T;

  await db.transaction("rw", table, db.outbox, async () => {
    await table.add(record);
    await outboxPut({
      table: tableName,
      recordId: record.id,
      operation: "create",
      payload: record as unknown as AnyEntity,
      tentative: 0,
      lastError: null,
      createdAt: now,
    });
  });

  return record;
}

export async function txUpdate<T extends BaseEntity>(
  tableName: SyncTableName,
  table: Table<T, string>,
  id: string,
  patch: Partial<Omit<T, "id" | "createdAt" | "updatedAt" | "deletedAt" | "syncStatus">>
): Promise<T> {
  const now = new Date().toISOString();
  let updated!: T;

  await db.transaction("rw", table, db.outbox, async () => {
    const existing = await table.get(id);
    if (!existing) {
      throw new Error("Enregistrement introuvable.");
    }
    updated = {
      ...existing,
      ...patch,
      updatedAt: now,
      syncStatus: "pending",
    };
    await table.put(updated);
    await outboxPut({
      table: tableName,
      recordId: id,
      operation: "update",
      payload: updated as unknown as AnyEntity,
      tentative: 0,
      lastError: null,
      createdAt: now,
    });
  });

  return updated;
}

export async function txSoftDelete<T extends BaseEntity>(
  tableName: SyncTableName,
  table: Table<T, string>,
  id: string
): Promise<T> {
  const now = new Date().toISOString();
  let deleted!: T;

  await db.transaction("rw", table, db.outbox, async () => {
    const existing = await table.get(id);
    if (!existing) {
      throw new Error("Enregistrement introuvable.");
    }
    deleted = {
      ...existing,
      deletedAt: now,
      updatedAt: now,
      syncStatus: "pending",
    };
    await table.put(deleted);
    await outboxPut({
      table: tableName,
      recordId: id,
      operation: "delete",
      payload: deleted as unknown as AnyEntity,
      tentative: 0,
      lastError: null,
      createdAt: now,
    });
  });

  return deleted;
}
