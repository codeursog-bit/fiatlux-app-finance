import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { isDatabaseConfigured, prisma } from "@/src/lib/prisma";
import { parsePermissions, type DriverPermission } from "@/src/lib/espace";
import { getAuthSecret, passwordVersion } from "@/src/server/auth/crypto";

/** Cookie distinct de celui de l'administrateur : une session chauffeur n'ouvre jamais une route admin. */
export const DRIVER_COOKIE_NAME = "motoparc_driver_session";
const DRIVER_TTL_SECONDS = 14 * 24 * 60 * 60;

interface DriverTokenPayload {
  kind: "driver";
  accountId: string;
  pv: string;
  exp: number;
}

function driverKey(): Buffer {
  // Clé dérivée : un jeton chauffeur ne peut pas être accepté comme jeton administrateur (et inversement)
  return createHmac("sha256", getAuthSecret()).update("motoparc:driver-session").digest();
}

export function signDriverToken(accountId: string, passwordHash: string): string {
  const payload: DriverTokenPayload = {
    kind: "driver",
    accountId,
    pv: passwordVersion(passwordHash),
    exp: Date.now() + DRIVER_TTL_SECONDS * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", driverKey()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export const DRIVER_COOKIE_MAX_AGE = DRIVER_TTL_SECONDS;

export function verifyDriverToken(token: string | undefined): DriverTokenPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  try {
    const expected = createHmac("sha256", driverKey()).update(encoded).digest("base64url");
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as DriverTokenPayload;
    if (parsed.kind !== "driver" || !parsed.accountId || !parsed.pv) return null;
    if (typeof parsed.exp !== "number" || parsed.exp <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface DriverSession {
  accountId: string;
  chauffeurId: string;
  username: string;
  permissions: DriverPermission[];
  mustChangePassword: boolean;
}

/**
 * Session chauffeur valide, ou null. Relue en base à chaque requête : compte désactivé,
 * chauffeur supprimé ou inactif, mot de passe changé = accès coupé immédiatement.
 */
export async function requireDriverSession(req: NextRequest): Promise<DriverSession | null> {
  if (!isDatabaseConfigured()) return null;
  const token = verifyDriverToken(req.cookies.get(DRIVER_COOKIE_NAME)?.value);
  if (!token) return null;

  const account = await prisma.chauffeurAccount.findUnique({ where: { id: token.accountId } });
  if (!account || !account.active) return null;
  if (passwordVersion(account.passwordHash) !== token.pv) return null;

  const chauffeur = await prisma.chauffeur.findUnique({
    where: { id: account.chauffeurId },
    select: { actif: true, deletedAt: true },
  });
  if (!chauffeur || chauffeur.deletedAt || !chauffeur.actif) return null;

  return {
    accountId: account.id,
    chauffeurId: account.chauffeurId,
    username: account.username,
    permissions: parsePermissions(account.permissions),
    mustChangePassword: account.mustChangePassword,
  };
}
