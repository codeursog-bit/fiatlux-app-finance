import Dexie, { type Table } from "dexie";
import type {
  Affectation,
  Chauffeur,
  Depense,
  MetaEntry,
  Moto,
  OutboxEntry,
  PaiementChauffeur,
  FondsMouvement,
  Panne,
  QuarantineEntry,
  Recette,
} from "@/src/lib/types";

export class MotoParcDB extends Dexie {
  motos!: Table<Moto, string>;
  chauffeurs!: Table<Chauffeur, string>;
  affectations!: Table<Affectation, string>;
  recettes!: Table<Recette, string>;
  depenses!: Table<Depense, string>;
  pannes!: Table<Panne, string>;
  paiementsChauffeur!: Table<PaiementChauffeur, string>;
  fondsMouvements!: Table<FondsMouvement, string>;
  outbox!: Table<OutboxEntry, number>;
  quarantine!: Table<QuarantineEntry, number>;
  meta!: Table<MetaEntry, string>;

  constructor() {
    super("motoparc-db");
    this.version(1).stores({
      motos: "&id, plaque, statut, updatedAt, deletedAt, syncStatus",
      chauffeurs: "&id, nom, actif, updatedAt, deletedAt, syncStatus",
      affectations:
        "&id, chauffeurId, motoId, dateDebut, dateFin, updatedAt, deletedAt, syncStatus",
      recettes:
        "&id, motoId, chauffeurId, date, updatedAt, deletedAt, syncStatus",
      depenses:
        "&id, motoId, panneId, categorie, date, updatedAt, deletedAt, syncStatus",
      pannes: "&id, motoId, statut, dateDebut, updatedAt, deletedAt, syncStatus",
      outbox: "++id, table, recordId, operation, createdAt",
      meta: "&key",
    });
    this.version(2).stores({
      quarantine: "++id, table, recordId, createdAt",
    });
    this.version(3).stores({
      paiementsChauffeur:
        "&id, chauffeurId, mois, datePaiement, updatedAt, deletedAt, syncStatus",
      fondsMouvements:
        "&id, chauffeurId, type, date, updatedAt, deletedAt, syncStatus",
    });
  }
}

export const db = new MotoParcDB();

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const row = await db.meta.get(key);
  return row ? (row.value as T) : fallback;
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  await db.meta.put({ key, value });
}

export async function getOrCreateClientOriginId(): Promise<string> {
  const existing = await getMeta<string | null>("clientOriginId", null);
  if (existing) return existing;
  const fresh = crypto.randomUUID();
  await setMeta("clientOriginId", fresh);
  return fresh;
}
