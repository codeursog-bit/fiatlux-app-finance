import { NextRequest } from "next/server";
import { passwordChangeSchema } from "@/src/lib/espace";
import { prisma } from "@/src/lib/prisma";
import { hashPassword, verifyPassword } from "@/src/server/auth/crypto";
import { isHttpsRequest } from "@/src/server/auth/guard";
import {
  DRIVER_COOKIE_MAX_AGE,
  DRIVER_COOKIE_NAME,
  requireDriverSession,
  signDriverToken,
} from "@/src/server/espace/driver-session";
import { fail, ok, readJson } from "@/src/server/espace/http";

export async function POST(req: NextRequest) {
  const session = await requireDriverSession(req);
  if (!session) return fail("Non autorisé.", 401);

  const parsed = passwordChangeSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Données invalides.", 400);

  const account = await prisma.chauffeurAccount.findUnique({ where: { id: session.accountId } });
  if (!account || !verifyPassword(parsed.data.actuel, account.passwordHash)) {
    return fail("Mot de passe actuel incorrect.", 403);
  }
  if (parsed.data.actuel === parsed.data.nouveau) {
    return fail("Le nouveau mot de passe doit être différent de l'ancien.", 400);
  }

  const passwordHash = hashPassword(parsed.data.nouveau);
  await prisma.chauffeurAccount.update({
    where: { id: account.id },
    data: { passwordHash, mustChangePassword: false },
  });

  // L'ancienne session devient invalide (empreinte du mot de passe) : on en rouvre une neuve
  const response = ok({ ok: true });
  response.cookies.set(DRIVER_COOKIE_NAME, signDriverToken(account.id, passwordHash), {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: DRIVER_COOKIE_MAX_AGE,
  });
  return response;
}
