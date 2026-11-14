import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseConfigured } from "@/src/lib/prisma";
import { requireAdminSession } from "@/src/server/auth/guard";
import { collectChangesSince } from "@/src/server/sync/apply";

const sinceQuerySchema = z.coerce.number().int().min(0).default(0);

export async function GET(req: NextRequest) {
  const session = await requireAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Base de données non configurée." },
      { status: 503 }
    );
  }

  const rawSince = req.nextUrl.searchParams.get("since") ?? "0";
  const parsed = sinceQuerySchema.safeParse(rawSince);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Paramètre 'since' invalide." },
      { status: 400 }
    );
  }

  try {
    const payload = await collectChangesSince(parsed.data);
    return NextResponse.json(payload);
  } catch (err) {
    console.error("[/api/sync/pull] erreur:", err);
    return NextResponse.json(
      { error: "Erreur lors de la récupération des modifications." },
      { status: 500 }
    );
  }
}
