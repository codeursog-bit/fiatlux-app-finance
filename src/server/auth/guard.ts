import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { isDatabaseConfigured, prisma } from "@/src/lib/prisma";
import {
  passwordVersion,
  type SessionPayload,
  verifyBearerTokenConstantTime,
  verifySessionToken,
} from "@/src/server/auth/crypto";

export const SESSION_COOKIE_NAME = "motoparc_session";

export function isHttpsRequest(req: NextRequest): boolean {
  const forwarded = req.headers.get("x-forwarded-proto");
  if (forwarded) {
    return forwarded.split(",")[0].trim().toLowerCase() === "https";
  }
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export async function requireAdminSession(
  req?: NextRequest
): Promise<SessionPayload | null> {
  if (!isDatabaseConfigured()) return null;

  let token: string | undefined;
  if (req) {
    token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  } else {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  }

  const session = verifySessionToken(token);
  if (!session) return null;

  // La session n'est valable que tant que le mot de passe n'a pas changé (relance du seed)
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { passwordHash: true },
  });
  if (!user || passwordVersion(user.passwordHash) !== session.pv) return null;

  return session;
}

export function requirePeerAuth(req: NextRequest): { ok: true } | { ok: false; status: number; error: string } {
  // L'en-tête Host est falsifiable : aucune exception « localhost ».
  // Pour tester en HTTP, définir explicitement ALLOW_INSECURE_PEER=true.
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_INSECURE_PEER !== "true" &&
    !isHttpsRequest(req)
  ) {
    return {
      ok: false,
      status: 403,
      error: "HTTPS obligatoire pour la synchronisation pair à pair.",
    };
  }

  const authHeader = req.headers.get("authorization");
  if (!verifyBearerTokenConstantTime(authHeader)) {
    return {
      ok: false,
      status: 401,
      error: "Jeton PEER_TOKEN invalide ou manquant.",
    };
  }

  return { ok: true };
}
