import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession } from "@/src/server/auth/guard";
import { getPeerSyncStatus, runPeerSyncCycle } from "@/src/server/sync/peer-worker";

const triggerSchema = z
  .object({
    forceFullPush: z.boolean().optional().default(false),
  })
  .optional();

export async function POST(req: NextRequest) {
  const session = await requireAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  let body: unknown = {};
  try {
    const text = await req.text();
    if (text) body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "JSON invalide." }, { status: 400 });
  }

  const parsed = triggerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Paramètres invalides." }, { status: 400 });
  }

  const result = await runPeerSyncCycle({
    forceFullPush: parsed.data?.forceFullPush ?? false,
    manual: true,
  });
  const status = await getPeerSyncStatus();

  return NextResponse.json({
    result,
    status,
  });
}
