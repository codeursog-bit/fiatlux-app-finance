import { NextRequest, NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/src/lib/prisma";
import { syncPushPayloadSchema } from "@/src/lib/validation";
import { requireAdminSession } from "@/src/server/auth/guard";
import { handlePush } from "@/src/server/sync/push-handler";

export async function POST(req: NextRequest) {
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide." }, { status: 400 });
  }

  const parsed = syncPushPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Charge utile de synchronisation invalide.",
        details: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  try {
    const outcome = await handlePush(parsed.data.changes, `client:${parsed.data.origin}`);
    return NextResponse.json(outcome);
  } catch (err) {
    console.error("[/api/sync/push] erreur:", err);
    return NextResponse.json(
      { error: "Erreur lors de l'application des modifications." },
      { status: 500 }
    );
  }
}
