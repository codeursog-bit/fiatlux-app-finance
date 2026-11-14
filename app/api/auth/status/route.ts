import { NextRequest, NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/src/lib/prisma";
import { requireAdminSession } from "@/src/server/auth/guard";

export async function GET(req: NextRequest) {
  const databaseConfigured = isDatabaseConfigured();
  const session = databaseConfigured ? await requireAdminSession(req) : null;
  return NextResponse.json({
    databaseConfigured,
    authenticated: Boolean(session),
    nodeRole: process.env.NODE_ROLE === "cloud" ? "cloud" : "local",
  });
}
