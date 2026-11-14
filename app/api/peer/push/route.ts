import { NextRequest, NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/src/lib/prisma";
import { peerPushPayloadSchema } from "@/src/lib/validation";
import { requirePeerAuth } from "@/src/server/auth/guard";
import { handlePush } from "@/src/server/sync/push-handler";

export async function POST(req: NextRequest) {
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide." }, { status: 400 });
  }

  const parsed = peerPushPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Données pair invalides.", details: parsed.error.issues },
      { status: 400 }
    );
  }

  try {
    const outcome = await handlePush(parsed.data.changes, parsed.data.originNodeId);
    return NextResponse.json(outcome);
  } catch (err) {
    console.error("[/api/peer/push] erreur:", err);
    return NextResponse.json(
      { error: "Erreur lors de la synchronisation pair." },
      { status: 500 }
    );
  }
}
