import { z } from "zod";

export const motoStatutSchema = z.enum([
  "en_service",
  "en_panne",
  "en_maintenance",
  "vendue",
]);

export const depenseCategorieSchema = z.enum([
  "carburant",
  "entretien",
  "reparation",
  "pieces",
  "assurance",
  "taxes",
  "autre",
]);

export const panneStatutSchema = z.enum([
  "ouverte",
  "en_reparation",
  "resolue",
]);

const isoDateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide (format AAAA-MM-JJ attendu)");

const isoTimestamp = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Horodatage ISO invalide");

const uuidSchema = z.string().uuid("Identifiant UUID invalide");

export const motoFormSchema = z.object({
  plaque: z
    .string()
    .trim()
    .min(2, "La plaque d'immatriculation est requise")
    .max(30, "Plaque trop longue"),
  marque: z
    .string()
    .trim()
    .min(1, "La marque est requise")
    .max(60, "Marque trop longue"),
  modele: z
    .string()
    .trim()
    .min(1, "Le modèle est requis")
    .max(60, "Modèle trop long"),
  dateAchat: isoDateOnly,
  prixAchat: z.coerce
    .number()
    .int("Le prix d'achat doit être un entier en FCFA")
    .min(1000, "Le prix d'achat doit être positif"),
  statut: motoStatutSchema,
  prixVente: z.union([z.coerce.number().int().nonnegative(), z.null()]).optional(),
  photo: z.string().max(400_000, "Image trop volumineuse").nullable().optional(),
  notes: z.string().max(2000, "Notes trop longues").nullable().optional(),
  chassis: z.string().trim().max(120).nullable().optional(),
  numeroMoteur: z.string().trim().max(120).nullable().optional(),
  cylindree: z.string().trim().max(120).nullable().optional(),
  couleur: z.string().trim().max(120).nullable().optional(),
  genre: z.string().trim().max(120).nullable().optional(),
  carrosserie: z.string().trim().max(120).nullable().optional(),
  sourceEnergie: z.string().trim().max(120).nullable().optional(),
  puissanceAdmin: z.string().trim().max(120).nullable().optional(),
  poidsVide: z.string().trim().max(120).nullable().optional(),
  poidsChargeAutorise: z.string().trim().max(120).nullable().optional(),
  chargeUtile: z.string().trim().max(120).nullable().optional(),
  proprietaireNom: z.string().trim().max(120).nullable().optional(),
  proprietaireProfession: z.string().trim().max(120).nullable().optional(),
  proprietaireTelephone: z.string().trim().max(120).nullable().optional(),
  proprietaireAdresse: z.string().trim().max(120).nullable().optional(),
  immatProvisoire: z.string().trim().max(120).nullable().optional(),
  precedenteImmat: z.string().trim().max(120).nullable().optional(),
  factureNumero: z.string().trim().max(120).nullable().optional(),
  vendeur: z.string().trim().max(120).nullable().optional(),
  modePaiementAchat: z.string().trim().max(120).nullable().optional(),
  anneeMiseEnCirculation: z.coerce.number().int().min(1990).max(2100).nullable().optional(),
  placesAssises: z.coerce.number().int().min(0).max(20).nullable().optional(),
  recepisseDate: isoDateOnly.nullable().optional(),
  recepisseValiditeJusqu: isoDateOnly.nullable().optional(),
  factureDate: isoDateOnly.nullable().optional(),
});

export const chauffeurFormSchema = z.object({
  nom: z
    .string()
    .trim()
    .min(2, "Le nom du chauffeur est requis")
    .max(100, "Nom trop long"),
  telephone: z
    .string()
    .trim()
    .regex(
      /^(?:\+242\s?|0)[0-9\s-]{7,15}$/,
      "Numéro invalide (ex. +242 06 600 00 00 ou 06 600 00 00)"
    ),
  pieceIdentite: z.string().trim().max(80).nullable().optional(),
  versementJournalier: z.coerce
    .number()
    .int("Le versement doit être un entier en FCFA")
    .min(0, "Le versement ne peut pas être négatif"),
  actif: z.boolean(),
});

export const affectationFormSchema = z.object({
  chauffeurId: uuidSchema,
  motoId: uuidSchema,
  dateDebut: isoDateOnly,
  dateFin: isoDateOnly.nullable().optional(),
});

export const recetteFormSchema = z.object({
  motoId: uuidSchema,
  chauffeurId: uuidSchema,
  date: isoDateOnly,
  montantVerse: z.coerce
    .number()
    .int("Montant entier en FCFA requis")
    .min(0, "Le montant versé ne peut pas être négatif"),
  montantAttendu: z.coerce
    .number()
    .int("Montant entier en FCFA requis")
    .min(0, "Le montant attendu ne peut pas être négatif"),
  note: z.string().max(1000).nullable().optional(),
});

export const depenseFormSchema = z.object({
  motoId: uuidSchema,
  panneId: uuidSchema.nullable().optional(),
  categorie: depenseCategorieSchema,
  montant: z.coerce
    .number()
    .int("Montant entier en FCFA requis")
    .min(1, "Le montant doit être supérieur à 0 FCFA"),
  date: isoDateOnly,
  note: z.string().max(1000).nullable().optional(),
});

export const panneFormSchema = z.object({
  motoId: uuidSchema,
  dateDebut: isoDateOnly,
  dateFin: isoDateOnly.nullable().optional(),
  description: z
    .string()
    .trim()
    .min(3, "Décrivez brièvement la panne")
    .max(2000),
  coutEstime: z.coerce
    .number()
    .int("Montant entier en FCFA requis")
    .min(0, "Le coût estimé ne peut pas être négatif"),
  coutReel: z.union([z.coerce.number().int().nonnegative(), z.null()]).optional(),
  statut: panneStatutSchema,
});

// ---------------------------------------------------------------------------
// Schémas de synchronisation : ils vérifient la STRUCTURE et les types, pas les règles
// de saisie des formulaires (téléphone, prix minimum…). Un enregistrement déjà accepté
// sur un appareil ne doit jamais être refusé par le serveur pour une règle d'interface.
// ---------------------------------------------------------------------------
const MAX_INT = 2_000_000_000; // limite des entiers PostgreSQL (Int 32 bits)
const fcfa = z.number().int().min(0).max(MAX_INT);
const shortText = (max: number) => z.string().max(max);

const baseSyncFields = {
  id: uuidSchema,
  createdAt: isoTimestamp,
  updatedAt: isoTimestamp,
  deletedAt: isoTimestamp.nullable(),
  syncStatus: z.string().max(20).optional(),
};

export const syncMotoSchema = z.object({
  ...baseSyncFields,
  plaque: shortText(60).min(1),
  marque: shortText(100),
  modele: shortText(100),
  dateAchat: isoDateOnly,
  prixAchat: fcfa,
  statut: motoStatutSchema,
  prixVente: fcfa.nullable(),
  photo: shortText(700_000).nullable(),
  notes: shortText(5000).nullable(),
  chassis: shortText(200).nullish(),
  numeroMoteur: shortText(200).nullish(),
  cylindree: shortText(200).nullish(),
  couleur: shortText(200).nullish(),
  genre: shortText(200).nullish(),
  carrosserie: shortText(200).nullish(),
  sourceEnergie: shortText(200).nullish(),
  puissanceAdmin: shortText(200).nullish(),
  poidsVide: shortText(200).nullish(),
  poidsChargeAutorise: shortText(200).nullish(),
  chargeUtile: shortText(200).nullish(),
  proprietaireNom: shortText(200).nullish(),
  proprietaireProfession: shortText(200).nullish(),
  proprietaireTelephone: shortText(200).nullish(),
  proprietaireAdresse: shortText(200).nullish(),
  immatProvisoire: shortText(200).nullish(),
  precedenteImmat: shortText(200).nullish(),
  factureNumero: shortText(200).nullish(),
  vendeur: shortText(200).nullish(),
  modePaiementAchat: shortText(200).nullish(),
  anneeMiseEnCirculation: z.number().int().min(0).max(MAX_INT).nullish(),
  placesAssises: z.number().int().min(0).max(MAX_INT).nullish(),
  recepisseDate: isoDateOnly.nullish(),
  recepisseValiditeJusqu: isoDateOnly.nullish(),
  factureDate: isoDateOnly.nullish(),
});

export const syncChauffeurSchema = z.object({
  ...baseSyncFields,
  nom: shortText(150).min(1),
  telephone: shortText(40),
  pieceIdentite: shortText(120).nullable(),
  versementJournalier: fcfa,
  actif: z.boolean(),
});

export const syncAffectationSchema = z.object({
  ...baseSyncFields,
  chauffeurId: uuidSchema,
  motoId: uuidSchema,
  dateDebut: isoDateOnly,
  dateFin: isoDateOnly.nullable(),
});

export const syncRecetteSchema = z.object({
  ...baseSyncFields,
  motoId: uuidSchema,
  chauffeurId: uuidSchema,
  date: isoDateOnly,
  montantVerse: fcfa,
  montantAttendu: fcfa,
  note: shortText(2000).nullable(),
});

export const syncDepenseSchema = z.object({
  ...baseSyncFields,
  motoId: uuidSchema,
  panneId: uuidSchema.nullable(),
  categorie: depenseCategorieSchema,
  montant: fcfa,
  date: isoDateOnly,
  note: shortText(2000).nullable(),
});

export const syncPanneSchema = z.object({
  ...baseSyncFields,
  motoId: uuidSchema,
  dateDebut: isoDateOnly,
  dateFin: isoDateOnly.nullable(),
  description: shortText(5000),
  coutEstime: fcfa,
  coutReel: fcfa.nullable(),
  statut: panneStatutSchema,
});

const fondsTypeSchema = z.enum(["dotation", "achat", "retour"]);

export const syncPaiementChauffeurSchema = z.object({
  ...baseSyncFields,
  chauffeurId: uuidSchema,
  mois: z.string().regex(/^\d{4}-\d{2}$/),
  baseRecette: fcfa,
  pourcentage: z.number().int().min(0).max(100),
  montant: fcfa,
  datePaiement: isoDateOnly,
  note: shortText(2000).nullable(),
});

export const syncFondsMouvementSchema = z.object({
  ...baseSyncFields,
  chauffeurId: uuidSchema,
  type: fondsTypeSchema,
  montant: fcfa,
  date: isoDateOnly,
  note: shortText(2000).nullable(),
});

export const paiementFormSchema = z.object({
  chauffeurId: uuidSchema,
  mois: z.string().regex(/^\d{4}-\d{2}$/, "Mois invalide"),
  baseRecette: z.coerce.number().int().min(0),
  pourcentage: z.coerce
    .number()
    .int("Le pourcentage doit être un nombre entier")
    .min(1, "Le pourcentage doit être entre 1 et 100")
    .max(100, "Le pourcentage doit être entre 1 et 100"),
  datePaiement: isoDateOnly,
  note: z.string().max(1000).nullable().optional(),
});

export const fondsFormSchema = z.object({
  chauffeurId: uuidSchema,
  type: fondsTypeSchema,
  montant: z.coerce
    .number()
    .int("Montant entier en FCFA requis")
    .min(1, "Le montant doit être supérieur à 0 FCFA"),
  date: isoDateOnly,
  note: z.string().max(1000).nullable().optional(),
});

export const syncChangeEnvelopeSchema = z.discriminatedUnion("table", [
  z.object({ table: z.literal("motos"), record: syncMotoSchema }),
  z.object({ table: z.literal("chauffeurs"), record: syncChauffeurSchema }),
  z.object({ table: z.literal("affectations"), record: syncAffectationSchema }),
  z.object({ table: z.literal("recettes"), record: syncRecetteSchema }),
  z.object({ table: z.literal("depenses"), record: syncDepenseSchema }),
  z.object({ table: z.literal("pannes"), record: syncPanneSchema }),
  z.object({
    table: z.literal("paiementsChauffeur"),
    record: syncPaiementChauffeurSchema,
  }),
  z.object({
    table: z.literal("fondsMouvements"),
    record: syncFondsMouvementSchema,
  }),
]);

export type ValidEnvelope = z.infer<typeof syncChangeEnvelopeSchema>;

export interface RejectedChange {
  table: string | null;
  id: string | null;
  error: string;
}

/**
 * Valide chaque changement séparément : un enregistrement invalide est refusé
 * (avec la raison) sans empêcher les autres d'être appliqués.
 */
export function validateEnvelopes(raw: unknown[]): {
  valid: ValidEnvelope[];
  rejected: RejectedChange[];
} {
  const valid: ValidEnvelope[] = [];
  const rejected: RejectedChange[] = [];
  for (const item of raw) {
    const parsed = syncChangeEnvelopeSchema.safeParse(item);
    if (parsed.success) {
      valid.push(parsed.data);
      continue;
    }
    const obj = (item ?? {}) as { table?: unknown; record?: { id?: unknown } };
    const issue = parsed.error.issues[0];
    const where = issue?.path?.length ? issue.path.join(".") : "enregistrement";
    rejected.push({
      table: typeof obj.table === "string" ? obj.table : null,
      id: typeof obj.record?.id === "string" ? obj.record.id : null,
      error: `${where} : ${issue?.message ?? "invalide"}`,
    });
  }
  return { valid, rejected };
}

export const syncPushPayloadSchema = z.object({
  origin: z.string().min(1).max(120),
  changes: z.array(z.unknown()).max(500),
});

export const peerPushPayloadSchema = z.object({
  originNodeId: z.string().min(1).max(120),
  changes: z.array(z.unknown()).max(1000),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Adresse e-mail invalide"),
  password: z.string().min(1, "Mot de passe requis"),
});
