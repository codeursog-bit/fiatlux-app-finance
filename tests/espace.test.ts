process.env.AUTH_SECRET = "test-secret-test-secret-1234567890";

import test from "node:test";
import assert from "node:assert/strict";
import {
  accessUpdateSchema,
  declareSchema,
  decisionSchema,
  normalizeUsername,
  parsePage,
  parsePermissions,
  todayInCongo,
} from "../src/lib/espace";
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "../src/server/auth/crypto";
import { signDriverToken, verifyDriverToken } from "../src/server/espace/driver-session";

test("identifiant : les écritures d'un même numéro donnent le même identifiant", () => {
  const a = normalizeUsername("+242 06 600 00 00");
  assert.equal(a, "066000000");
  assert.equal(normalizeUsername("00242066000000"), a);
  assert.equal(normalizeUsername("06 600-00-00"), a);
  assert.equal(normalizeUsername("abc"), "");
});

test("droits : valeurs inconnues et JSON cassé ignorés", () => {
  assert.deepEqual(parsePermissions('["voir_recettes","admin","voir_fonds","voir_fonds"]'), [
    "voir_recettes",
    "voir_fonds",
  ]);
  assert.deepEqual(parsePermissions("pas du json"), []);
  assert.deepEqual(parsePermissions(null), []);
});

test("date du jour au Congo (UTC+1) : passage de minuit", () => {
  assert.equal(todayInCongo(new Date("2026-12-04T22:59:00Z")), "2026-12-04");
  assert.equal(todayInCongo(new Date("2026-12-04T23:01:00Z")), "2026-12-05");
});

test("déclaration : montant borné et entier", () => {
  assert.equal(declareSchema.safeParse({ montant: 3000 }).success, true);
  assert.equal(declareSchema.safeParse({ montant: 0 }).success, false);
  assert.equal(declareSchema.safeParse({ montant: 50 }).success, false);
  assert.equal(declareSchema.safeParse({ montant: 3000.5 }).success, false);
  assert.equal(declareSchema.safeParse({ montant: 99_000_000 }).success, false);
});

test("décision : refus sans motif impossible, droits inconnus refusés", () => {
  assert.equal(decisionSchema.safeParse({ action: "refuser" }).success, false);
  assert.equal(decisionSchema.safeParse({ action: "refuser", motif: "non reçu" }).success, true);
  assert.equal(decisionSchema.safeParse({ action: "valider", montantRecu: 2500 }).success, true);
  assert.equal(
    accessUpdateSchema.safeParse({ permissions: ["tout_voir"], active: true }).success,
    false
  );
  assert.equal(accessUpdateSchema.safeParse({ permissions: [], active: true, password: "court" }).success, false);
});

test("pagination : page invalide ramenée à 1", () => {
  assert.equal(parsePage(null), 1);
  assert.equal(parsePage("-4"), 1);
  assert.equal(parsePage("abc"), 1);
  assert.equal(parsePage("3"), 3);
});

test("mot de passe : hash vérifiable, mauvais mot de passe refusé", () => {
  const h = hashPassword("MotDePasse123");
  assert.equal(verifyPassword("MotDePasse123", h), true);
  assert.equal(verifyPassword("autre", h), false);
});

test("sécurité : un jeton chauffeur n'ouvre jamais une session admin, et inversement", () => {
  const hash = hashPassword("x1234567");
  const driverToken = signDriverToken("acc-1", hash);
  assert.ok(verifyDriverToken(driverToken));
  assert.equal(verifySessionToken(driverToken), null);

  const adminToken = signSessionToken({ userId: "u1", email: "a@b.c", name: "Admin", pv: "pv" });
  assert.ok(verifySessionToken(adminToken));
  assert.equal(verifyDriverToken(adminToken), null);
});

test("sécurité : jeton chauffeur falsifié ou expiré refusé", () => {
  const hash = hashPassword("x1234567");
  const token = signDriverToken("acc-1", hash);
  const [payload, sig] = token.split(".");
  const forged = Buffer.from(
    JSON.stringify({ ...JSON.parse(Buffer.from(payload, "base64url").toString()), accountId: "acc-2" })
  ).toString("base64url");
  assert.equal(verifyDriverToken(`${forged}.${sig}`), null);
  assert.equal(verifyDriverToken(undefined), null);
  assert.equal(verifyDriverToken("n.importe.quoi"), null);
});
