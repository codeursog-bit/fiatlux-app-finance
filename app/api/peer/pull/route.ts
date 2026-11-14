import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseConfigured } from "@/src/lib/prisma";
import { requirePeerAuth } from "@/src/server/auth/guard";
import { collectChangesSince } from "@/src/server/sync/apply";

const querySchema = z.object({
  since: z.coerce.number().int().min(0).default(0),
  excludeOrigin: z.string().max(120).optional(),
});

export async function GET(req: NextRequest) {
  const auth = requirePeerAuth(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Base de données non configurée." },
      { status: 503 }
    );
  }

  const parsed = querySchema.safeParse({
    since: req.nextUrl.searchParams.get("since") ?? "0",
    excludeOrigin: req.nextUrl.searchParams.get("excludeOrigin") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json({ error: "Paramètres invalides." }, { status: 400 });
  }

  try {
    const payload = await collectChangesSince(
      parsed.data.since,
      parsed.data.excludeOrigin
    );
    return NextResponse.json(payload);
  } catch (err) {
    console.error("[/api/peer/pull] erreur:", err);
    return NextResponse.json(
      { error: "Erreur lors du tirage pair." },
      { status: 500 }
    );
  }
}
