import { db } from "@/src/lib/db";
import { txCreate, txSoftDelete } from "@/src/lib/repositories/base";
import type { FondsMouvement } from "@/src/lib/types";

export type FondsCreateInput = Omit<
  FondsMouvement,
  "id" | "createdAt" | "updatedAt" | "deletedAt" | "syncStatus"
>;

export const fondsRepo = {
  async list(): Promise<FondsMouvement[]> {
    const items = await db.fondsMouvements.filter((f) => !f.deletedAt).toArray();
    return items.sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
    );
  },

  async create(input: FondsCreateInput): Promise<FondsMouvement> {
    return txCreate("fondsMouvements", db.fondsMouvements, {
      ...input,
      montant: Math.round(input.montant),
      note: input.note?.trim() || null,
    });
  },

  async softDelete(id: string): Promise<FondsMouvement> {
    return txSoftDelete("fondsMouvements", db.fondsMouvements, id);
  },
};
