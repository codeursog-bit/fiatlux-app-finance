import test from "node:test";
import assert from "node:assert/strict";
import {
  getAffectationForChauffeurAt,
  recetteDuMois,
  shiftAnchor,
  soldeFonds,
  versementRange,
} from "../src/lib/finance";
import { syncChangeEnvelopeSchema } from "../src/lib/validation";
import { TABLE_FIELDS, rowToEnvelope } from "../src/server/sync/tables";

const base = {
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  deletedAt: null,
  syncStatus: "synced" as const,
};
const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";

test("périodes : semaine (lundi), mois, année", () => {
  assert.deepEqual(
    [versementRange("week", "2026-12-04", 1).start, versementRange("week", "2026-12-04", 1).end],
    ["2026-11-30", "2026-12-06"]
  );
  const m = versementRange("month", "2026-02-10");
  assert.equal(m.start, "2026-02-01");
  assert.equal(m.end, "2026-02-28");
  assert.equal(versementRange("year", "2026-12-04").end, "2026-12-31");
});

test("navigation de période : fin de mois et année", () => {
  assert.equal(shiftAnchor("month", "2026-01-31", 1), "2026-02-28");
  assert.equal(shiftAnchor("month", "2026-01-15", -1), "2025-12-15");
  assert.equal(shiftAnchor("week", "2026-12-04", -1), "2026-11-27");
  assert.equal(shiftAnchor("year", "2026-12-04", -1), "2025-12-04");
});

test("recette du mois ignore les autres mois, autres chauffeurs et suppressions", () => {
  const r = (chauffeurId: string, date: string, montantVerse: number, deletedAt: string | null = null) =>
    ({ ...base, id: crypto.randomUUID(), motoId: U2, chauffeurId, date, montantVerse, montantAttendu: 3000, note: null, deletedAt });
  const list = [r(U1, "2026-12-01", 3000), r(U1, "2026-12-15", 2000), r(U1, "2026-11-30", 9999), r(U2, "2026-12-02", 5000), r(U1, "2026-12-03", 700, "x")];
  assert.equal(recetteDuMois(U1, "2026-12", list), 5000);
});

test("affectation à une date : l'ancienne moto garde ses anciennes recettes", () => {
  const a = (motoId: string, dateDebut: string, dateFin: string | null) =>
    ({ ...base, id: crypto.randomUUID(), chauffeurId: U1, motoId, dateDebut, dateFin });
  const aff = [a("M1", "2026-10-01", "2026-11-15"), a("M2", "2026-11-15", null)];
  assert.equal(getAffectationForChauffeurAt(U1, "2026-10-20", aff)?.motoId, "M1");
  assert.equal(getAffectationForChauffeurAt(U1, "2026-12-01", aff)?.motoId, "M2");
  assert.equal(getAffectationForChauffeurAt(U1, "2026-09-01", aff), undefined);
});

test("solde du fonds de fonctionnement", () => {
  const f = (type: "dotation" | "achat" | "retour", montant: number) =>
    ({ ...base, id: crypto.randomUUID(), chauffeurId: U1, type, montant, date: "2026-12-01", note: null });
  const s = soldeFonds(U1, [f("dotation", 20000), f("achat", 12500), f("retour", 2500), f("dotation", 5000)]);
  assert.deepEqual(s, { remis: 25000, achats: 12500, retours: 2500, solde: 10000 });
});

test("synchro : une ancienne moto sans les nouveaux champs reste acceptée", () => {
  const ok = syncChangeEnvelopeSchema.safeParse({
    table: "motos",
    record: { ...base, id: U1, plaque: "295 PA 6", marque: "TVS", modele: "NEO NX", dateAchat: "2026-10-06", prixAchat: 510000, statut: "en_service", prixVente: null, photo: null, notes: null },
  });
  assert.equal(ok.success, true);
});

test("synchro : paiement et fonds validés, pourcentage hors 0-100 refusé", () => {
  const pay = { ...base, id: U1, chauffeurId: U2, mois: "2026-12", baseRecette: 90000, pourcentage: 30, montant: 27000, datePaiement: "2026-12-04", note: null };
  assert.equal(syncChangeEnvelopeSchema.safeParse({ table: "paiementsChauffeur", record: pay }).success, true);
  assert.equal(syncChangeEnvelopeSchema.safeParse({ table: "paiementsChauffeur", record: { ...pay, pourcentage: 150 } }).success, false);
  const fonds = { ...base, id: U1, chauffeurId: U2, type: "dotation", montant: 20000, date: "2026-12-04", note: null };
  assert.equal(syncChangeEnvelopeSchema.safeParse({ table: "fondsMouvements", record: fonds }).success, true);
  assert.equal(syncChangeEnvelopeSchema.safeParse({ table: "fondsMouvements", record: { ...fonds, type: "autre" } }).success, false);
});

test("serveur : les nouvelles tables sont déclarées avec leurs champs", () => {
  assert.ok(TABLE_FIELDS.paiementsChauffeur.includes("pourcentage"));
  assert.ok(TABLE_FIELDS.fondsMouvements.includes("type"));
  assert.ok(TABLE_FIELDS.motos.includes("chassis"));
  const env = rowToEnvelope("motos", { id: U1, createdAt: new Date(), updatedAt: new Date(), deletedAt: null, plaque: "X" });
  assert.equal((env.record as unknown as Record<string, unknown>).chassis, null);
});
