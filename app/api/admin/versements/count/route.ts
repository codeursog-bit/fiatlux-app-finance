import { NextRequest } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { requireAdminSession } from "@/src/server/auth/guard";
import { fail, ok } from "@/src/server/espace/http";

/** Nombre de versements à valider (pastille de notification de l'administrateur). */
export async function GET(req: NextRequest) {
  const session = await requireAdminSession(req);
  if (!session) return fail("Non autorisé.", 401);
  const pending = await prisma.versementDeclare.count({ where: { statut: "en_attente" } });
  return ok({ pending });
}
