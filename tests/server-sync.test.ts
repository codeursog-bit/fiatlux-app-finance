import assert from "node:assert/strict";
import { test } from "node:test";
import { applyChangesInTx, collectChangesInTx } from "@/src/server/sync/apply";
import { fakeDb } from "./helpers/fake-server-db";
import { validateEnvelopes } from "@/src/lib/validation";
import type { SyncChangeEnvelope } from "@/src/lib/types";

const U = "11111111-1111-4111-8111-111111111111";

function moto(over: Record<string, unknown> = {}): SyncChangeEnvelope {
  return {
    table: "motos",
    record: {
      id: U,
      plaque: "BZV-001",
      marque: "Haojue",
      modele: "DK150",
      dateAchat: "2026-01-10",
      prixAchat: 650000,
      statut: "en_service",
      prixVente: null,
      photo: null,
      notes: null,
      createdAt: "2026-01-10T08:00:00.000Z",
      updatedAt: "2026-01-10T08:00:00.000Z",
      deletedAt: null,
      syncStatus: "pending",
      ...over,
    },
  } as unknown as SyncChangeEnvelope;
}

const NOW = new Date("2026-06-01T12:00:00.000Z");

test("la dernière modification gagne, les plus anciennes sont ignorées", async () => {
  const { tx, tables } = fakeDb();
  await applyChangesInTx(tx, [moto()], "a", NOW);
  const r1 = await applyChangesInTx(tx, [moto({ plaque: "NEW", updatedAt: "2026-02-01T00:00:00.000Z" })], "a", NOW);
  assert.equal(r1.results[0].status, "applied");
  const r2 = await applyChangesInTx(tx, [moto({ plaque: "OLD", updatedAt: "2026-01-15T00:00:00.000Z" })], "b", NOW);
  assert.equal(r2.results[0].status, "skipped_stale");
  assert.equal(tables.moto.get(U)?.plaque, "NEW");
});

test("rejouer le même lot est sans effet (idempotent, pas de changement inutile)", async () => {
  const { tx, changes } = fakeDb();
  await applyChangesInTx(tx, [moto()], "a", NOW);
  const again = await applyChangesInTx(tx, [moto()], "a", NOW);
  assert.equal(again.results[0].status, "already_applied");
  assert.equal(changes.length, 1);
});

test("égalité exacte d'updatedAt : le même gagnant quel que soit l'ordre d'arrivée", async () => {
  const t = "2026-03-01T00:00:00.000Z";
  const A = moto({ plaque: "AAA", updatedAt: t });
  const B = moto({ plaque: "BBB", updatedAt: t });

  const x = fakeDb();
  await applyChangesInTx(x.tx, [A], "n1", NOW);
  await applyChangesInTx(x.tx, [B], "n2", NOW);

  const y = fakeDb();
  await applyChangesInTx(y.tx, [B], "n2", NOW);
  await applyChangesInTx(y.tx, [A], "n1", NOW);

  assert.equal(x.tables.moto.get(U)?.plaque, y.tables.moto.get(U)?.plaque);
});

test("une date dans le futur est ramenée à l'heure du serveur", async () => {
  const { tx, tables } = fakeDb();
  await applyChangesInTx(tx, [moto({ updatedAt: "2030-01-01T00:00:00.000Z" })], "a", NOW);
  assert.equal((tables.moto.get(U)?.updatedAt as Date).toISOString(), NOW.toISOString());
});

test("le curseur vient des lignes lues : rien n'est sauté, même avec l'anti-écho", async () => {
  const { tx } = fakeDb();
  const ids = [1, 2, 3].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
  await applyChangesInTx(tx, [moto({ id: ids[0] })], "pc", NOW);
  await applyChangesInTx(tx, [moto({ id: ids[1], updatedAt: "2026-01-11T00:00:00.000Z" })], "tel", NOW);
  await applyChangesInTx(tx, [moto({ id: ids[2], updatedAt: "2026-01-12T00:00:00.000Z" })], "pc", NOW);

  const page = await collectChangesInTx(tx, 0, "pc");
  assert.equal(page.changes.length, 1); // seul le téléphone
  assert.equal(page.seq, 3); // mais le curseur avance sur tout ce qui a été lu
  assert.equal(page.hasMore, false);

  const empty = await collectChangesInTx(tx, 3, "pc");
  assert.equal(empty.seq, 3);
  assert.equal(empty.changes.length, 0);
});

test("la validation refuse un enregistrement sans bloquer les autres", () => {
  const good = moto();
  const bad = moto({ id: "22222222-2222-4222-8222-222222222222", prixAchat: 99_999_999_999 });
  const notAnObject = { table: "motos" };
  const { valid, rejected } = validateEnvelopes([good, bad, notAnObject]);
  assert.equal(valid.length, 1);
  assert.equal(rejected.length, 2);
  assert.equal(rejected[0].id, "22222222-2222-4222-8222-222222222222");
});

test("la validation de synchro n'applique pas les règles de saisie des formulaires", () => {
  // un téléphone au format libre ou un petit prix ont déjà été acceptés sur l'appareil
  const { valid, rejected } = validateEnvelopes([moto({ prixAchat: 500, plaque: "X" })]);
  assert.equal(rejected.length, 0);
  assert.equal(valid.length, 1);
});
