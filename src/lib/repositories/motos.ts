import { db } from "@/src/lib/db";
import {
  txCreate,
  txSoftDelete,
  txUpdate,
} from "@/src/lib/repositories/base";
import { MOTO_EXTRA_DEFAULTS, type Moto, type MotoStatut } from "@/src/lib/types";

type MotoExtras = Pick<Moto, keyof typeof MOTO_EXTRA_DEFAULTS>;
export type MotoCreateInput = Omit<
  Moto,
  "id" | "createdAt" | "updatedAt" | "deletedAt" | "syncStatus" | keyof MotoExtras
> &
  Partial<MotoExtras>;
export type MotoUpdateInput = Partial<MotoCreateInput>;

const TEXT_EXTRAS = [
  "chassis",
  "numeroMoteur",
  "cylindree",
  "couleur",
  "genre",
  "carrosserie",
  "sourceEnergie",
  "puissanceAdmin",
  "poidsVide",
  "poidsChargeAutorise",
  "chargeUtile",
  "proprietaireNom",
  "proprietaireProfession",
  "proprietaireTelephone",
  "proprietaireAdresse",
  "immatProvisoire",
  "precedenteImmat",
  "recepisseDate",
  "recepisseValiditeJusqu",
  "factureNumero",
  "factureDate",
  "vendeur",
  "modePaiementAchat",
] as const;

/** Nettoie les champs optionnels de la fiche : texte vide → null, numéros en majuscules. */
function cleanExtras<T extends Partial<MotoCreateInput>>(input: T): T {
  const out: Record<string, unknown> = { ...input };
  for (const key of TEXT_EXTRAS) {
    if (key in out) {
      const v = out[key];
      out[key] = typeof v === "string" && v.trim() ? v.trim() : null;
    }
  }
  for (const key of ["chassis", "numeroMoteur"] as const) {
    if (typeof out[key] === "string") out[key] = (out[key] as string).toUpperCase();
  }
  return out as T;
}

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
    const merged = cleanExtras({ ...MOTO_EXTRA_DEFAULTS, ...input }) as typeof input &
      MotoExtras;
    return txCreate("motos", db.motos, {
      ...merged,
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
      ...cleanExtras(patch),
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
