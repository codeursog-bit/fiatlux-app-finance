import { z } from "zod";

/** Droits de visibilité que l'administrateur peut accorder à un chauffeur (déclarer un versement est toujours permis). */
export const DRIVER_PERMISSIONS = ["voir_recettes", "voir_paiements", "voir_fonds"] as const;
export type DriverPermission = (typeof DRIVER_PERMISSIONS)[number];

export const DRIVER_PERMISSION_LABELS: Record<DriverPermission, string> = {
  voir_recettes: "Voir ses recettes validées",
  voir_paiements: "Voir ses paiements (part du chauffeur)",
  voir_fonds: "Voir son fonds de fonctionnement",
};

export type DeclarationStatut = "en_attente" | "valide" | "refuse";

export const DECLARATION_STATUT_LABELS: Record<DeclarationStatut, string> = {
  en_attente: "En attente de validation",
  valide: "Validé",
  refuse: "Refusé",
};

export const MAX_DECLARATION_FCFA = 1_000_000;

/** Lit la liste de droits stockée en base ; toute valeur inconnue est ignorée. */
export function parsePermissions(raw: unknown): DriverPermission[] {
  let list: unknown = raw;
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  const known = new Set<string>(DRIVER_PERMISSIONS);
  return Array.from(new Set(list.filter((p): p is DriverPermission => typeof p === "string" && known.has(p))));
}

/**
 * Identifiant de connexion d'un chauffeur = son numéro de téléphone, réduit aux chiffres locaux
 * (+242 06 600 00 00, 00242066000000 et 06 600 00 00 donnent le même identifiant).
 */
export function normalizeUsername(input: string): string {
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("00242")) digits = digits.slice(5);
  else if (digits.startsWith("242") && digits.length > 9) digits = digits.slice(3);
  return digits;
}

/** Date du jour à Brazzaville / Pointe-Noire (AAAA-MM-JJ), indépendante du fuseau du serveur. */
export function todayInCongo(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Brazzaville",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export const driverLoginSchema = z.object({
  identifiant: z.string().trim().min(3, "Identifiant requis").max(60),
  password: z.string().min(1, "Mot de passe requis").max(200),
});

export const declareSchema = z.object({
  montant: z.coerce
    .number()
    .int("Montant entier en FCFA requis")
    .min(100, "Le montant doit être d'au moins 100 FCFA")
    .max(MAX_DECLARATION_FCFA, "Montant trop élevé, vérifiez votre saisie"),
  note: z.string().trim().max(200, "Note trop longue").optional().nullable(),
});

export const passwordChangeSchema = z.object({
  actuel: z.string().min(1, "Mot de passe actuel requis").max(200),
  nouveau: z
    .string()
    .min(8, "Le nouveau mot de passe doit faire au moins 8 caractères")
    .max(200),
});

export const accessUpdateSchema = z.object({
  password: z
    .string()
    .min(8, "Le mot de passe doit faire au moins 8 caractères")
    .max(200)
    .optional(),
  permissions: z.array(z.enum(DRIVER_PERMISSIONS)).max(DRIVER_PERMISSIONS.length),
  active: z.boolean(),
});

export const decisionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("valider"),
    montantRecu: z.coerce.number().int().min(1).max(MAX_DECLARATION_FCFA).optional(),
  }),
  z.object({
    action: z.literal("refuser"),
    motif: z.string().trim().min(3, "Indiquez le motif du refus").max(300),
  }),
]);

export const PAGE_SIZE = 10;

export function parsePage(raw: string | null): number {
  const n = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(n) && n >= 1 && n <= 100_000 ? n : 1;
}
