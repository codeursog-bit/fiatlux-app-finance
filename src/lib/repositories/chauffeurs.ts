import { db } from "@/src/lib/db";
import {
  txCreate,
  txSoftDelete,
  txUpdate,
} from "@/src/lib/repositories/base";
import type { Chauffeur } from "@/src/lib/types";

export type ChauffeurCreateInput = Omit<
  Chauffeur,
  "id" | "createdAt" | "updatedAt" | "deletedAt" | "syncStatus"
>;
export type ChauffeurUpdateInput = Partial<ChauffeurCreateInput>;

export const chauffeursRepo = {
  async list(): Promise<Chauffeur[]> {
    return db.chauffeurs
      .filter((c) => !c.deletedAt)
      .sortBy("nom");
  },

  async getById(id: string): Promise<Chauffeur | undefined> {
    const item = await db.chauffeurs.get(id);
    return item && !item.deletedAt ? item : undefined;
  },

  async create(input: ChauffeurCreateInput): Promise<Chauffeur> {
    return txCreate("chauffeurs", db.chauffeurs, {
      ...input,
      nom: input.nom.trim(),
      telephone: input.telephone.trim(),
      pieceIdentite: input.pieceIdentite?.trim() || null,
      versementJournalier: Math.round(input.versementJournalier),
    });
  },

  async update(id: string, patch: ChauffeurUpdateInput): Promise<Chauffeur> {
    return txUpdate("chauffeurs", db.chauffeurs, id, {
      ...patch,
      ...(patch.nom !== undefined ? { nom: patch.nom.trim() } : {}),
      ...(patch.telephone !== undefined
        ? { telephone: patch.telephone.trim() }
        : {}),
      ...(patch.pieceIdentite !== undefined
        ? { pieceIdentite: patch.pieceIdentite?.trim() || null }
        : {}),
      ...(patch.versementJournalier !== undefined
        ? { versementJournalier: Math.round(patch.versementJournalier) }
        : {}),
    });
  },

  async softDelete(id: string): Promise<Chauffeur> {
    return txSoftDelete("chauffeurs", db.chauffeurs, id);
  },
};
