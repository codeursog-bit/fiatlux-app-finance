import { db } from "@/src/lib/db";
import {
  txCreate,
  txSoftDelete,
  txUpdate,
} from "@/src/lib/repositories/base";
import type { Moto, MotoStatut } from "@/src/lib/types";

export type MotoCreateInput = Omit<
  Moto,
  "id" | "createdAt" | "updatedAt" | "deletedAt" | "syncStatus"
>;
export type MotoUpdateInput = Partial<MotoCreateInput>;

async function assertUniquePlaque(plaque: string, excludeId?: string) {
  const normalized = plaque.trim().toUpperCase();
  const all = await db.motos.filter((m) => !m.deletedAt).toArray();
  const clash = all.find(
    (m) => m.id !== excludeId && m.plaque.trim().toUpperCase() === normalized
  );
  if (clash) {
    throw new Error(`La plaque ${normalized} est déjà enregistrée sur une autre moto.`);
  }
}

export const motosRepo = {
  async list(): Promise<Moto[]> {
    return db.motos
      .filter((m) => !m.deletedAt)
      .reverse()
      .sortBy("createdAt");
  },

  async getById(id: string): Promise<Moto | undefined> {
    const item = await db.motos.get(id);
    return item && !item.deletedAt ? item : undefined;
  },

  async create(input: MotoCreateInput): Promise<Moto> {
    await assertUniquePlaque(input.plaque);
    return txCreate("motos", db.motos, {
      ...input,
      plaque: input.plaque.trim().toUpperCase(),
      prixAchat: Math.round(input.prixAchat),
      prixVente: input.prixVente != null ? Math.round(input.prixVente) : null,
      notes: input.notes?.trim() || null,
    });
  },

  async update(id: string, patch: MotoUpdateInput): Promise<Moto> {
    if (patch.plaque !== undefined) {
      await assertUniquePlaque(patch.plaque, id);
    }
    return txUpdate("motos", db.motos, id, {
      ...patch,
      ...(patch.plaque !== undefined
        ? { plaque: patch.plaque.trim().toUpperCase() }
        : {}),
      ...(patch.prixAchat !== undefined
        ? { prixAchat: Math.round(patch.prixAchat) }
        : {}),
      ...(patch.prixVente !== undefined
        ? { prixVente: patch.prixVente != null ? Math.round(patch.prixVente) : null }
        : {}),
    });
  },

  async updateStatut(
    id: string,
    statut: MotoStatut,
    prixVente?: number | null
  ): Promise<Moto> {
    return txUpdate("motos", db.motos, id, {
      statut,
      ...(prixVente !== undefined
        ? { prixVente: prixVente != null ? Math.round(prixVente) : null }
        : {}),
    });
  },

  async softDelete(id: string): Promise<Moto> {
    return txSoftDelete("motos", db.motos, id);
  },
};
