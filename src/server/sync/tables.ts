import type { SyncChangeEnvelope, SyncTableName } from "@/src/lib/types";

export const SYNC_TABLES: readonly SyncTableName[] = [
  "motos",
  "chauffeurs",
  "affectations",
  "recettes",
  "depenses",
  "pannes",
  "paiementsChauffeur",
  "fondsMouvements",
];

/** Champs métier de chaque table (hors id, createdAt, updatedAt, deletedAt, syncStatus). */
export const TABLE_FIELDS: Record<SyncTableName, readonly string[]> = {
  motos: [
    "plaque",
    "marque",
    "modele",
    "dateAchat",
    "prixAchat",
    "statut",
    "prixVente",
    "photo",
    "notes",
    "chassis",
    "numeroMoteur",
    "cylindree",
    "couleur",
    "anneeMiseEnCirculation",
    "genre",
    "carrosserie",
    "sourceEnergie",
    "puissanceAdmin",
    "placesAssises",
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
  ],
  chauffeurs: ["nom", "telephone", "pieceIdentite", "versementJournalier", "actif"],
  affectations: ["chauffeurId", "motoId", "dateDebut", "dateFin"],
  recettes: ["motoId", "chauffeurId", "date", "montantVerse", "montantAttendu", "note"],
  depenses: ["motoId", "panneId", "categorie", "montant", "date", "note"],
  pannes: [
    "motoId",
    "dateDebut",
    "dateFin",
    "description",
    "coutEstime",
    "coutReel",
    "statut",
  ],
  paiementsChauffeur: [
    "chauffeurId",
    "mois",
    "baseRecette",
    "pourcentage",
    "montant",
    "datePaiement",
    "note",
  ],
  fondsMouvements: ["chauffeurId", "type", "montant", "date", "note"],
};

export type Row = Record<string, unknown>;

/** Sous-ensemble des méthodes Prisma utilisées (permet de tester sans base). */
export interface SyncDelegate {
  findUnique(args: { where: { id: string } }): Promise<Row | null>;
  findMany(args: { where?: { id: { in: string[] } } }): Promise<Row[]>;
  create(args: { data: Row }): Promise<unknown>;
  update(args: { where: { id: string }; data: Row }): Promise<unknown>;
}

export interface TxLike {
  moto: SyncDelegate;
  chauffeur: SyncDelegate;
  affectation: SyncDelegate;
  recette: SyncDelegate;
  depense: SyncDelegate;
  panne: SyncDelegate;
  paiementChauffeur: SyncDelegate;
  fondsMouvement: SyncDelegate;
  change: {
    create(args: {
      data: { table: string; recordId: string; origin: string };
    }): Promise<{ seq: number }>;
    findMany(args: {
      where: { seq: { gt: number } };
      orderBy: { seq: "asc" };
      take: number;
    }): Promise<Array<{ seq: number; table: string; recordId: string; origin: string }>>;
  };
  $queryRaw?: (query: TemplateStringsArray, ...values: unknown[]) => Promise<unknown>;
}

export function delegateFor(tx: TxLike, table: SyncTableName): SyncDelegate {
  switch (table) {
    case "motos":
      return tx.moto;
    case "chauffeurs":
      return tx.chauffeur;
    case "affectations":
      return tx.affectation;
    case "recettes":
      return tx.recette;
    case "depenses":
      return tx.depense;
    case "pannes":
      return tx.panne;
    case "paiementsChauffeur":
      return tx.paiementChauffeur;
    case "fondsMouvements":
      return tx.fondsMouvement;
  }
}

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

/** Convertit une ligne de base de données en enveloppe de synchronisation. */
export function rowToEnvelope(table: SyncTableName, row: Row): SyncChangeEnvelope {
  const record: Row = {
    id: row.id,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
    deletedAt: row.deletedAt ? iso(row.deletedAt) : null,
    syncStatus: "synced",
  };
  for (const field of TABLE_FIELDS[table]) {
    record[field] = row[field] ?? null;
  }
  return { table, record } as unknown as SyncChangeEnvelope;
}

/** Données à écrire en base à partir d'une enveloppe validée. */
export function envelopeToData(
  table: SyncTableName,
  record: Row,
  dates: { createdAt: Date; updatedAt: Date; deletedAt: Date | null }
): Row {
  const data: Row = { ...dates, syncStatus: "synced" };
  for (const field of TABLE_FIELDS[table]) {
    data[field] = record[field] ?? null;
  }
  return data;
}

/** Clé de contenu canonique, utilisée pour départager deux écritures simultanées. */
export function contentKey(
  table: SyncTableName,
  source: Row,
  deletedAt: Date | null
): string {
  return (
    JSON.stringify(TABLE_FIELDS[table].map((f) => source[f] ?? null)) +
    "|" +
    (deletedAt ? deletedAt.toISOString() : "")
  );
}
