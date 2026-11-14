import assert from "node:assert/strict";
import { test } from "node:test";
import { computeDashboardMetrics, getWeekKey, resolvePeriodRange } from "@/src/lib/finance";
import type { Depense, Moto, Recette } from "@/src/lib/types";

const TODAY = "2026-06-30";
const base = { createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", deletedAt: null, syncStatus: "synced" as const };

const moto = (id: string, over: Partial<Moto> = {}): Moto => ({
  id, plaque: id.toUpperCase(), marque: "H", modele: "D", dateAchat: "2026-01-01",
  prixAchat: 600000, statut: "en_service", prixVente: null, photo: null, notes: null, ...base, ...over,
});
const rec = (id: string, motoId: string, date: string, montantVerse: number): Recette => ({
  id, motoId, chauffeurId: "c1", date, montantVerse, montantAttendu: 7000, note: null, ...base,
});
const dep = (id: string, motoId: string, date: string, montant: number): Depense => ({
  id, motoId, panneId: null, categorie: "carburant", montant, date, note: null, ...base,
});

const range = () => resolvePeriodRange("month", undefined, undefined, TODAY);
const empty = { chauffeurs: [], affectations: [], pannes: [] };

test("les recettes d'une moto supprimée ne gonflent plus les totaux", () => {
  const data = {
    ...empty,
    motos: [moto("m1"), moto("m2", { deletedAt: "2026-06-10T00:00:00.000Z" })],
    recettes: [rec("r1", "m1", "2026-06-20", 7000), rec("r2", "m2", "2026-06-20", 9000)],
    depenses: [dep("d1", "m2", "2026-06-20", 1000)],
  };
  const m = computeDashboardMetrics(range(), data, TODAY);
  assert.equal(m.recettesTotal, 7000);
  assert.equal(m.depensesTotal, 0);
  assert.equal(m.investissementTotal, 600000);
});

test("faible rentabilité : net négatif sur 30 jours seulement, pas pour une moto récente ou rentable", () => {
  const data = {
    ...empty,
    motos: [
      moto("perte"),
      moto("rentable"),
      moto("recente", { dateAchat: "2026-06-20" }),
    ],
    recettes: [rec("r1", "rentable", "2026-06-25", 50000)],
    depenses: [
      dep("d1", "perte", "2026-06-25", 30000),
      dep("d2", "recente", "2026-06-25", 30000),
    ],
  };
  const m = computeDashboardMetrics(range(), data, TODAY);
  assert.deepEqual(m.alertes.motosFaibleRentabilite.map((x) => x.moto.id), ["perte"]);
});

test("début de semaine : le dimanche bascule dans la semaine suivante si réglé sur dimanche", () => {
  const sunday = "2026-06-28"; // dimanche
  const monday = "2026-06-29";
  assert.notEqual(getWeekKey(sunday, 1), getWeekKey(monday, 1));
  assert.equal(getWeekKey(sunday, 0), getWeekKey(monday, 0));
});
