import { networkInterfaces } from "node:os";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/src/server/auth/guard";
import { getPeerSyncStatus } from "@/src/server/sync/peer-worker";

function getLanAddresses(): string[] {
  const nets = networkInterfaces();
  const results: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === "IPv4" && !net.internal) {
        results.push(net.address);
      }
    }
  }
  return results;
}

export async function GET(req: NextRequest) {
  const session = await requireAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  const peer = await getPeerSyncStatus();
  const lanIps = getLanAddresses();
  const hostHeader = req.headers.get("host") || "";
  const proto = req.headers.get("x-forwarded-proto") || "http";

  return NextResponse.json({
    ...peer,
    lanIps,
    currentOrigin: hostHeader ? `${proto}://${hostHeader}` : null,
  });
}
