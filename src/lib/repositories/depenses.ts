import { db } from "@/src/lib/db";
import {
  txCreate,
  txSoftDelete,
  txUpdate,
} from "@/src/lib/repositories/base";
import type { Depense } from "@/src/lib/types";

export type DepenseCreateInput = Omit<
  Depense,
  "id" | "createdAt" | "updatedAt" | "deletedAt" | "syncStatus"
>;
export type DepenseUpdateInput = Partial<DepenseCreateInput>;

export const depensesRepo = {
  async list(): Promise<Depense[]> {
    const items = await db.depenses.filter((d) => !d.deletedAt).toArray();
    return items.sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
    );
  },

  async getById(id: string): Promise<Depense | undefined> {
    const item = await db.depenses.get(id);
    return item && !item.deletedAt ? item : undefined;
  },

  async create(input: DepenseCreateInput): Promise<Depense> {
    return txCreate("depenses", db.depenses, {
      ...input,
      montant: Math.round(input.montant),
      note: input.note?.trim() || null,
    });
  },

  async update(id: string, patch: DepenseUpdateInput): Promise<Depense> {
    return txUpdate("depenses", db.depenses, id, {
      ...patch,
      ...(patch.montant !== undefined
        ? { montant: Math.round(patch.montant) }
        : {}),
      ...(patch.note !== undefined ? { note: patch.note?.trim() || null } : {}),
    });
  },

  async softDelete(id: string): Promise<Depense> {
    return txSoftDelete("depenses", db.depenses, id);
  },
};
