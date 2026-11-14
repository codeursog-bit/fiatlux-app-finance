import { db } from "@/src/lib/db";
import {
  txCreate,
  txSoftDelete,
  txUpdate,
} from "@/src/lib/repositories/base";
import type { Recette } from "@/src/lib/types";

export type RecetteCreateInput = Omit<
  Recette,
  "id" | "createdAt" | "updatedAt" | "deletedAt" | "syncStatus"
>;
export type RecetteUpdateInput = Partial<RecetteCreateInput>;

export const recettesRepo = {
  async list(): Promise<Recette[]> {
    const items = await db.recettes.filter((r) => !r.deletedAt).toArray();
    return items.sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
    );
  },

  async getById(id: string): Promise<Recette | undefined> {
    const item = await db.recettes.get(id);
    return item && !item.deletedAt ? item : undefined;
  },

  async findDuplicates(motoId: string, date: string, excludeId?: string): Promise<Recette[]> {
    return db.recettes
      .filter(
        (r) =>
          !r.deletedAt &&
          r.motoId === motoId &&
          r.date === date &&
          r.id !== excludeId
      )
      .toArray();
  },

  async create(input: RecetteCreateInput): Promise<Recette> {
    return txCreate("recettes", db.recettes, {
      ...input,
      montantVerse: Math.round(input.montantVerse),
      montantAttendu: Math.round(input.montantAttendu),
      note: input.note?.trim() || null,
    });
  },

  async update(id: string, patch: RecetteUpdateInput): Promise<Recette> {
    return txUpdate("recettes", db.recettes, id, {
      ...patch,
      ...(patch.montantVerse !== undefined
        ? { montantVerse: Math.round(patch.montantVerse) }
        : {}),
      ...(patch.montantAttendu !== undefined
        ? { montantAttendu: Math.round(patch.montantAttendu) }
        : {}),
      ...(patch.note !== undefined ? { note: patch.note?.trim() || null } : {}),
    });
  },

  async softDelete(id: string): Promise<Recette> {
    return txSoftDelete("recettes", db.recettes, id);
  },
};
