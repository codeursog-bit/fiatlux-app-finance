import { NextRequest } from "next/server";
import { isHttpsRequest } from "@/src/server/auth/guard";
import { DRIVER_COOKIE_NAME } from "@/src/server/espace/driver-session";
import { ok } from "@/src/server/espace/http";

export async function POST(req: NextRequest) {
  const response = ok({ ok: true });
  response.cookies.set(DRIVER_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: 0,
  });
  return response;
}
