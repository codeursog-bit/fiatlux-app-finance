import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { validateEnvelopes } from "@/src/lib/validation";
import { applyChangesInTx, collectChangesInTx } from "@/src/server/sync/apply";
import { db, setMeta } from "@/src/lib/db";
import { motosRepo } from "@/src/lib/repositories";
import { syncNow } from "@/src/lib/sync";
import { restoreFullBackup } from "@/src/lib/export";
import { clearAllBusinessData } from "@/src/lib/demo-data";
import { DEFAULT_APP_SETTINGS } from "@/src/lib/types";
import { fakeDb } from "./helpers/fake-server-db";

// --- Environnement « navigateur » minimal + serveur simulé branché sur le vrai moteur ---
Object.defineProperty(globalThis, "window", { value: globalThis, configurable: true });
Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });

let server = fakeDb();
const instanceId = "instance-test";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (url.startsWith("/api/sync/push")) {
    const body = JSON.parse(String(init?.body));
    const { valid, rejected } = validateEnvelopes(body.changes);
    const out = await applyChangesInTx(server.tx, valid as never, `client:${body.origin}`);
    return json({ ok: true, ...out, instanceId, rejected });
  }
  if (url.startsWith("/api/sync/pull")) {
    const since = Number(new URL(url, "http://x").searchParams.get("since"));
    const page = await collectChangesInTx(server.tx, since);
    return json({ ...page, instanceId, nodeId: "serveur" });
  }
  return json({ error: "inconnu" }, 404);
}) as typeof fetch;

async function reset() {
  server = fakeDb();
  await Promise.all([
    db.motos.clear(), db.chauffeurs.clear(), db.affectations.clear(), db.recettes.clear(),
    db.depenses.clear(), db.pannes.clear(), db.outbox.clear(), db.quarantine.clear(), db.meta.clear(),
  ]);
  await setMeta("authProfile", { mode: "server", serverSessionActive: true });
}

const payload = (plaque: string) => ({
  plaque, marque: "Haojue", modele: "DK150", dateAchat: "2026-01-01",
  prixAchat: 650000, statut: "en_service" as const, prixVente: null, photo: null, notes: null,
});

beforeEach(reset);

test("un enregistrement refusé par le serveur est mis en quarantaine et ne bloque pas le reste", async () => {
  const good = await motosRepo.create(payload("GOOD-1"));
  const bad = await motosRepo.create(payload("BAD-1"));
  // valeur impossible à stocker côté serveur (dépasse un entier PostgreSQL)
  const corrupted = { ...bad, prixAchat: 99_999_999_999 };
  await db.motos.put(corrupted);
  await db.outbox.where("recordId").equals(bad.id).modify({ payload: corrupted });

  const res = await syncNow({ manual: true });
  assert.equal(res.ok, true);
  assert.equal(await db.outbox.count(), 0, "la file se vide, plus de blocage");
  assert.equal(server.tables.moto.size, 1);
  assert.ok(server.tables.moto.has(good.id));
  const q = await db.quarantine.toArray();
  assert.equal(q.length, 1);
  assert.equal(q[0].recordId, bad.id);

  // une correction par l'utilisateur repart normalement et sort de la quarantaine
  await motosRepo.update(bad.id, { prixAchat: 700000 });
  await syncNow({ manual: true });
  assert.equal(await db.quarantine.count(), 0);
  assert.ok(server.tables.moto.has(bad.id));
});

test("restauration : les valeurs de la sauvegarde remplacent celles, plus récentes, du serveur", async () => {
  const moto = await motosRepo.create(payload("RESTO-1"));
  await syncNow({ manual: true });
  const backupMoto = { ...(await db.motos.get(moto.id))! };

  await motosRepo.update(moto.id, { modele: "MODIFIE-APRES" });
  await syncNow({ manual: true });
  assert.equal(server.tables.moto.get(moto.id)?.modele, "MODIFIE-APRES");

  await restoreFullBackup({
    version: 1, exportedAt: new Date().toISOString(), settings: DEFAULT_APP_SETTINGS,
    motos: [backupMoto], chauffeurs: [], affectations: [], recettes: [], depenses: [], pannes: [],
  });
  await syncNow({ manual: true });

  assert.equal(server.tables.moto.get(moto.id)?.modele, "DK150", "le serveur a bien été restauré");
  assert.equal((await db.motos.get(moto.id))?.modele, "DK150", "et l'appareil n'a pas été re-écrasé");
});

test("tout effacer se propage au serveur au lieu de réapparaître", async () => {
  const moto = await motosRepo.create(payload("WIPE-1"));
  await syncNow({ manual: true });
  assert.equal(server.tables.moto.get(moto.id)?.deletedAt, null);

  await clearAllBusinessData();
  await syncNow({ manual: true });
  assert.ok(server.tables.moto.get(moto.id)?.deletedAt, "supprimé côté serveur");
  assert.ok((await db.motos.get(moto.id))?.deletedAt, "et il ne revient pas après le tirage");
});

test("en mode démo, rien ne part vers le serveur", async () => {
  await db.meta.put({ key: "demoMode", value: true });
  await motosRepo.create(payload("DEMO-1"));
  const res = await syncNow({ manual: true });
  assert.equal(res.ok, false);
  assert.equal(server.tables.moto.size, 0);
});

test("le tirage récupère les modifications faites ailleurs", async () => {
  await applyChangesInTx(
    server.tx,
    [{
      table: "motos",
      record: {
        id: "99999999-9999-4999-8999-999999999999", ...payload("AILLEURS-1"),
        createdAt: "2026-02-01T00:00:00.000Z", updatedAt: "2026-02-01T00:00:00.000Z",
        deletedAt: null, syncStatus: "synced",
      },
    }] as never,
    "client:autre-appareil"
  );
  const res = await syncNow({ manual: true });
  assert.equal(res.pulled, 1);
  assert.equal((await db.motos.get("99999999-9999-4999-8999-999999999999"))?.plaque, "AILLEURS-1");
});
