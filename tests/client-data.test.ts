import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { db } from "@/src/lib/db";
import { affectationsRepo, chauffeursRepo, motosRepo, pannesRepo } from "@/src/lib/repositories";
import { linkedDepenseId } from "@/src/lib/repositories/pannes";
import { clearAllBusinessData, hasRealData, loadDemoData } from "@/src/lib/demo-data";
import { restoreFullBackup, type FullBackupPayload } from "@/src/lib/export";
import { DEFAULT_APP_SETTINGS } from "@/src/lib/types";

async function reset() {
  await Promise.all([
    db.motos.clear(),
    db.chauffeurs.clear(),
    db.affectations.clear(),
    db.recettes.clear(),
    db.depenses.clear(),
    db.pannes.clear(),
    db.outbox.clear(),
    db.quarantine.clear(),
    db.meta.clear(),
  ]);
}

async function newMoto(plaque = "BZV-100") {
  return motosRepo.create({
    plaque,
    marque: "Haojue",
    modele: "DK150",
    dateAchat: "2026-01-01",
    prixAchat: 650000,
    statut: "en_service",
    prixVente: null,
    photo: null,
    notes: null,
  });
}

beforeEach(reset);

test("file d'envoi : plusieurs modifications du même enregistrement = une seule entrée", async () => {
  const moto = await newMoto();
  await motosRepo.update(moto.id, { modele: "A" });
  await motosRepo.update(moto.id, { modele: "B" });
  const entries = await db.outbox.where("recordId").equals(moto.id).toArray();
  assert.equal(entries.length, 1);
  assert.equal((entries[0].payload as { modele: string }).modele, "B");
});

test("panne : la dépense de réparation a un identifiant déterministe et reste unique", async () => {
  const moto = await newMoto();
  const panne = await pannesRepo.create({
    motoId: moto.id,
    dateDebut: "2026-03-01",
    dateFin: null,
    description: "Chaîne cassée",
    coutEstime: 20000,
    coutReel: null,
    statut: "ouverte",
  });
  await pannesRepo.update(panne.id, { statut: "resolue", dateFin: "2026-03-03", coutReel: 25000 }, { setMotoEnService: true });
  await pannesRepo.update(panne.id, { coutReel: 30000 });

  const deps = await db.depenses.filter((d) => !d.deletedAt).toArray();
  assert.equal(deps.length, 1);
  assert.equal(deps[0].id, linkedDepenseId(panne.id));
  assert.equal(deps[0].montant, 30000);
  assert.equal((await db.motos.get(moto.id))?.statut, "en_service");
});

test("panne : effacer le coût réel ou supprimer la panne retire la dépense liée", async () => {
  const moto = await newMoto();
  const panne = await pannesRepo.create({
    motoId: moto.id, dateDebut: "2026-03-01", dateFin: "2026-03-02",
    description: "Pneu", coutEstime: 5000, coutReel: 6000, statut: "resolue",
  });
  assert.equal((await db.depenses.filter((d) => !d.deletedAt).count()), 1);

  await pannesRepo.update(panne.id, { coutReel: null });
  assert.equal((await db.depenses.filter((d) => !d.deletedAt).count()), 0);

  await pannesRepo.update(panne.id, { coutReel: 7000 });
  assert.equal((await db.depenses.filter((d) => !d.deletedAt).count()), 1);

  await pannesRepo.softDelete(panne.id);
  assert.equal((await db.depenses.filter((d) => !d.deletedAt).count()), 0);
});

test("affectations : deux appareils qui affectent la même moto → une seule reste active", async () => {
  const moto = await newMoto();
  const base = { motoId: moto.id, dateFin: null, deletedAt: null, syncStatus: "synced" as const };
  const c1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const c2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  await db.affectations.bulkAdd([
    { ...base, id: "11111111-1111-4111-8111-111111111111", chauffeurId: c1, dateDebut: "2026-04-01", createdAt: "2026-04-01T08:00:00.000Z", updatedAt: "2026-04-01T08:00:00.000Z" },
    { ...base, id: "22222222-2222-4222-8222-222222222222", chauffeurId: c2, dateDebut: "2026-04-02", createdAt: "2026-04-02T08:00:00.000Z", updatedAt: "2026-04-02T08:00:00.000Z" },
  ]);
  const fixed = await affectationsRepo.repairActiveConflicts();
  assert.equal(fixed, 1);
  const active = await db.affectations.filter((a) => !a.deletedAt && a.dateFin === null).toArray();
  assert.equal(active.length, 1);
  assert.equal(active[0].chauffeurId, c2); // la plus récente est conservée
  assert.equal(await affectationsRepo.repairActiveConflicts(), 0); // stable
});

function emptyBackup(over: Partial<FullBackupPayload> = {}): FullBackupPayload {
  return {
    version: 1, exportedAt: new Date().toISOString(), settings: DEFAULT_APP_SETTINGS,
    motos: [], chauffeurs: [], affectations: [], recettes: [], depenses: [], pannes: [], ...over,
  };
}

test("restauration : remet l'état de la sauvegarde, retire le reste, ignore l'invalide", async () => {
  const keep = await newMoto("KEEP-1");
  const gone = await newMoto("GONE-1");
  const old = { ...keep, updatedAt: "2025-01-01T00:00:00.000Z", plaque: "ANCIEN" };
  const invalid = { ...keep, id: "33333333-3333-4333-8333-333333333333", prixAchat: 99_999_999_999 };

  const res = await restoreFullBackup(emptyBackup({ motos: [old, invalid as never] }));
  assert.equal(res.imported, 1);
  assert.equal(res.skipped.length, 1);
  assert.equal(res.removed, 1);

  const restored = await db.motos.get(keep.id);
  assert.equal(restored?.plaque, "ANCIEN");
  // updatedAt « maintenant » : sinon le serveur (plus récent) refuserait la restauration
  assert.ok(Date.parse(restored!.updatedAt) > Date.parse("2026-01-01"));
  assert.ok((await db.motos.get(gone.id))?.deletedAt);

  const queued = await db.outbox.toArray();
  assert.equal(queued.length, 2); // la moto restaurée + la suppression de l'autre
});

test("données de démo : refusées sur de vraies données, jamais envoyées au serveur", async () => {
  await newMoto();
  await assert.rejects(loadDemoData(), /vraies données/);
  assert.equal(await hasRealData(), true);

  await reset();
  await loadDemoData();
  assert.equal(await db.outbox.count(), 0);
  assert.ok((await db.motos.count()) > 0);
  assert.equal((await db.meta.get("demoMode"))?.value, true);

  const res = await clearAllBusinessData();
  assert.equal(res.mode, "demo");
  assert.equal(await db.motos.count(), 0);
  assert.equal((await db.meta.get("demoMode"))?.value, false);
});

test("tout effacer (vraies données) : marque tout supprimé et l'envoie au serveur", async () => {
  const moto = await newMoto();
  await chauffeursRepo.create({
    nom: "Jean", telephone: "+242 06 000 00 00", pieceIdentite: null, versementJournalier: 7000, actif: true,
  });
  await db.outbox.clear();

  const res = await clearAllBusinessData();
  assert.equal(res.mode, "real");
  assert.equal(res.count, 2);
  assert.ok((await db.motos.get(moto.id))?.deletedAt);
  const queued = await db.outbox.toArray();
  assert.equal(queued.length, 2);
  assert.ok(queued.every((q) => q.operation === "delete"));
});
