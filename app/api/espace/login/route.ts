import { NextRequest } from "next/server";
import { driverLoginSchema, normalizeUsername } from "@/src/lib/espace";
import { isDatabaseConfigured, prisma } from "@/src/lib/prisma";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  dummyPasswordCheck,
  recordLoginFailure,
  verifyPassword,
} from "@/src/server/auth/crypto";
import { isHttpsRequest } from "@/src/server/auth/guard";
import {
  DRIVER_COOKIE_MAX_AGE,
  DRIVER_COOKIE_NAME,
  signDriverToken,
} from "@/src/server/espace/driver-session";
import { clientIp, fail, ok, readJson } from "@/src/server/espace/http";

export async function POST(req: NextRequest) {
  if (!isDatabaseConfigured()) return fail("Serveur non configuré.", 503);

  const body = await readJson(req);
  const parsed = driverLoginSchema.safeParse(body);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Données invalides.", 400);
  }

  const username = normalizeUsername(parsed.data.identifiant);
  const rateKeys = [`drv-ip:${clientIp(req)}`, `drv-user:${username}`];
  const limit = checkLoginRateLimit(rateKeys);
  if (!limit.allowed) {
    return fail(`Trop de tentatives. Réessayez dans ${limit.retryAfterSec} secondes.`, 429);
  }

  const BAD = "Identifiant ou mot de passe incorrect.";
  try {
    const account = username
      ? await prisma.chauffeurAccount.findUnique({ where: { username } })
      : null;
    if (!account) {
      dummyPasswordCheck(parsed.data.password);
      recordLoginFailure(rateKeys);
      return fail(BAD, 401);
    }
    if (!verifyPassword(parsed.data.password, account.passwordHash)) {
      recordLoginFailure(rateKeys);
      return fail(BAD, 401);
    }
    if (!account.active) return fail("Ce compte est désactivé. Contactez votre responsable.", 403);

    const chauffeur = await prisma.chauffeur.findUnique({
      where: { id: account.chauffeurId },
      select: { nom: true, actif: true, deletedAt: true },
    });
    if (!chauffeur || chauffeur.deletedAt || !chauffeur.actif) {
      return fail("Ce compte est désactivé. Contactez votre responsable.", 403);
    }

    clearLoginFailures(rateKeys);
    await prisma.chauffeurAccount.update({
      where: { id: account.id },
      data: { lastLoginAt: new Date() },
    });

    const response = ok({ nom: chauffeur.nom, mustChangePassword: account.mustChangePassword });
    response.cookies.set(DRIVER_COOKIE_NAME, signDriverToken(account.id, account.passwordHash), {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttpsRequest(req),
      path: "/",
      maxAge: DRIVER_COOKIE_MAX_AGE,
    });
    return response;
  } catch (err) {
    console.error("[/api/espace/login]", err);
    return fail("Service momentanément indisponible.", 503);
  }
}
