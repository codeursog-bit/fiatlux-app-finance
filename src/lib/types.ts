export type SyncTableName =
  | "motos"
  | "chauffeurs"
  | "affectations"
  | "recettes"
  | "depenses"
  | "pannes"
  | "paiementsChauffeur"
  | "fondsMouvements";

export type SyncStatus = "pending" | "synced";

export type MotoStatut = "en_service" | "en_panne" | "en_maintenance" | "vendue";

export type DepenseCategorie =
  | "carburant"
  | "entretien"
  | "reparation"
  | "pieces"
  | "assurance"
  | "taxes"
  | "autre";

export type PanneStatut = "ouverte" | "en_reparation" | "resolue";

export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  syncStatus: SyncStatus;
}

export interface Moto extends BaseEntity {
  plaque: string;
  marque: string;
  modele: string;
  dateAchat: string;
  prixAchat: number;
  statut: MotoStatut;
  prixVente: number | null;
  photo: string | null;
  notes: string | null;
  // --- Fiche technique (récépissé / carte grise) ---
  chassis: string | null;
  numeroMoteur: string | null;
  cylindree: string | null;
  couleur: string | null;
  anneeMiseEnCirculation: number | null;
  genre: string | null;
  carrosserie: string | null;
  sourceEnergie: string | null;
  puissanceAdmin: string | null;
  placesAssises: number | null;
  poidsVide: string | null;
  poidsChargeAutorise: string | null;
  chargeUtile: string | null;
  // --- Propriétaire et récépissé ---
  proprietaireNom: string | null;
  proprietaireProfession: string | null;
  proprietaireTelephone: string | null;
  proprietaireAdresse: string | null;
  immatProvisoire: string | null;
  precedenteImmat: string | null;
  recepisseDate: string | null;
  recepisseValiditeJusqu: string | null;
  // --- Facture d'achat ---
  factureNumero: string | null;
  factureDate: string | null;
  vendeur: string | null;
  modePaiementAchat: string | null;
}

/** Champs optionnels de la fiche moto (tous null par défaut). */
export const MOTO_EXTRA_DEFAULTS = {
  chassis: null,
  numeroMoteur: null,
  cylindree: null,
  couleur: null,
  anneeMiseEnCirculation: null,
  genre: null,
  carrosserie: null,
  sourceEnergie: null,
  puissanceAdmin: null,
  placesAssises: null,
  poidsVide: null,
  poidsChargeAutorise: null,
  chargeUtile: null,
  proprietaireNom: null,
  proprietaireProfession: null,
  proprietaireTelephone: null,
  proprietaireAdresse: null,
  immatProvisoire: null,
  precedenteImmat: null,
  recepisseDate: null,
  recepisseValiditeJusqu: null,
  factureNumero: null,
  factureDate: null,
  vendeur: null,
  modePaiementAchat: null,
} as const;

export type FondsMouvementType = "dotation" | "achat" | "retour";

/** Paiement (part du chauffeur) calculé sur la recette d'un mois. Les chiffres sont figés à l'enregistrement. */
export interface PaiementChauffeur extends BaseEntity {
  chauffeurId: string;
  mois: string; // AAAA-MM
  baseRecette: number;
  pourcentage: number;
  montant: number;
  datePaiement: string;
  note: string | null;
}

/** Mouvement du fonds de fonctionnement remis à un chauffeur (ex. 20 000 pour acheter les commandes). */
export interface FondsMouvement extends BaseEntity {
  chauffeurId: string;
  type: FondsMouvementType;
  montant: number;
  date: string;
  note: string | null;
}

export interface Chauffeur extends BaseEntity {
  nom: string;
  telephone: string;
  pieceIdentite: string | null;
  versementJournalier: number;
  actif: boolean;
}

export interface Affectation extends BaseEntity {
  chauffeurId: string;
  motoId: string;
  dateDebut: string;
  dateFin: string | null;
}

export interface Recette extends BaseEntity {
  motoId: string;
  chauffeurId: string;
  date: string;
  montantVerse: number;
  montantAttendu: number;
  note: string | null;
}

export interface Depense extends BaseEntity {
  motoId: string;
  panneId: string | null;
  categorie: DepenseCategorie;
  montant: number;
  date: string;
  note: string | null;
}

export interface Panne extends BaseEntity {
  motoId: string;
  dateDebut: string;
  dateFin: string | null;
  description: string;
  coutEstime: number;
  coutReel: number | null;
  statut: PanneStatut;
}

export type AnyEntity =
  | Moto
  | Chauffeur
  | Affectation
  | Recette
  | Depense
  | Panne
  | PaiementChauffeur
  | FondsMouvement;

export type OutboxOperation = "create" | "update" | "delete";

export interface OutboxEntry {
  id?: number;
  table: SyncTableName;
  recordId: string;
  operation: OutboxOperation;
  payload: AnyEntity;
  tentative: number;
  lastError: string | null;
  createdAt: string;
}

/** Modification refusée par le serveur : conservée ici pour ne pas bloquer le reste. */
export interface QuarantineEntry {
  id?: number;
  table: SyncTableName;
  recordId: string;
  payload: AnyEntity;
  error: string;
  createdAt: string;
}

export interface MetaEntry {
  key: string;
  value: unknown;
}

export interface AppSettings {
  businessName: string;
  currency: string;
  weekStartsOn: 1 | 0; // 1 = Lundi, 0 = Dimanche
  autoLockMinutes: 1 | 5 | 15 | 0; // 0 = Jamais
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  businessName: "FIAT LUX services",
  currency: "FCFA",
  weekStartsOn: 1,
  autoLockMinutes: 5,
};

export const MOTO_STATUT_LABELS: Record<MotoStatut, string> = {
  en_service: "En service",
  en_panne: "En panne",
  en_maintenance: "En maintenance",
  vendue: "Vendue",
};

export const DEPENSE_CATEGORIE_LABELS: Record<DepenseCategorie, string> = {
  carburant: "Carburant",
  entretien: "Entretien",
  reparation: "Réparation",
  pieces: "Pièces",
  assurance: "Assurance",
  taxes: "Taxes",
  autre: "Autre",
};

export const FONDS_TYPE_LABELS: Record<FondsMouvementType, string> = {
  dotation: "Remise de fonds",
  achat: "Achat effectué",
  retour: "Retour de fonds",
};

export const PANNE_STATUT_LABELS: Record<PanneStatut, string> = {
  ouverte: "Ouverte",
  en_reparation: "En réparation",
  resolue: "Résolue",
};

export type SyncChangeEnvelope =
  | { table: "motos"; record: Moto }
  | { table: "chauffeurs"; record: Chauffeur }
  | { table: "affectations"; record: Affectation }
  | { table: "recettes"; record: Recette }
  | { table: "depenses"; record: Depense }
  | { table: "pannes"; record: Panne }
  | { table: "paiementsChauffeur"; record: PaiementChauffeur }
  | { table: "fondsMouvements"; record: FondsMouvement };
