import { db } from "@/src/lib/db";
import { txCreate, txSoftDelete } from "@/src/lib/repositories/base";
import type { PaiementChauffeur } from "@/src/lib/types";

export type PaiementCreateInput = Omit<
  PaiementChauffeur,
  "id" | "createdAt" | "updatedAt" | "deletedAt" | "syncStatus" | "montant"
>;

export const paiementsRepo = {
  async list(): Promise<PaiementChauffeur[]> {
    const items = await db.paiementsChauffeur.filter((p) => !p.deletedAt).toArray();
    return items.sort(
      (a, b) =>
        b.datePaiement.localeCompare(a.datePaiement) ||
        b.createdAt.localeCompare(a.createdAt)
    );
  },

  /** Le montant est calculé ici et figé : il ne change plus si les recettes ou le pourcentage changent après. */
  async create(input: PaiementCreateInput): Promise<PaiementChauffeur> {
    const baseRecette = Math.round(input.baseRecette);
    const pourcentage = Math.round(input.pourcentage);
    return txCreate("paiementsChauffeur", db.paiementsChauffeur, {
      ...input,
      baseRecette,
      pourcentage,
      montant: Math.round((baseRecette * pourcentage) / 100),
      note: input.note?.trim() || null,
    });
  },

  async softDelete(id: string): Promise<PaiementChauffeur> {
    return txSoftDelete("paiementsChauffeur", db.paiementsChauffeur, id);
  },
};
