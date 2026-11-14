import { NextRequest, NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/src/lib/prisma";
import { loginSchema } from "@/src/lib/validation";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  dummyPasswordCheck,
  passwordVersion,
  recordLoginFailure,
  signSessionToken,
  verifyPassword,
} from "@/src/server/auth/crypto";
import { isHttpsRequest, SESSION_COOKIE_NAME } from "@/src/server/auth/guard";

export async function POST(req: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          "Base de données PostgreSQL non configurée sur ce serveur. Démarrez en mode local hors ligne ou configurez DATABASE_URL.",
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Requête JSON invalide." },
      { status: 400 }
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Données invalides." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  const rateKeys = [`ip:${ip}`, `email:${email}`];

  const limit = checkLoginRateLimit(rateKeys);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Trop de tentatives échouées. Réessayez dans ${limit.retryAfterSec} secondes.`,
      },
      { status: 429 }
    );
  }

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      dummyPasswordCheck(parsed.data.password);
      recordLoginFailure(rateKeys);
      return NextResponse.json(
        { error: "E-mail ou mot de passe incorrect." },
        { status: 401 }
      );
    }

    const valid = verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      recordLoginFailure(rateKeys);
      return NextResponse.json(
        { error: "E-mail ou mot de passe incorrect." },
        { status: 401 }
      );
    }

    clearLoginFailures(rateKeys);

    let token: string;
    try {
      token = signSessionToken({
        userId: user.id,
        email: user.email,
        name: user.name,
        pv: passwordVersion(user.passwordHash),
      });
    } catch (secretError) {
      console.error("[/api/auth/login] AUTH_SECRET manquant ou invalide :", secretError);
      return NextResponse.json(
        {
          error:
            "Configuration serveur incomplète : AUTH_SECRET est absent ou trop court (16 caractères minimum).",
        },
        { status: 500 }
      );
    }

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttpsRequest(req),
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: "Impossible de joindre la base de données PostgreSQL." },
      { status: 503 }
    );
  }
}
