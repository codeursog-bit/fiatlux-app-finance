import { NextRequest } from "next/server";
import { PAGE_SIZE, parsePage } from "@/src/lib/espace";
import { prisma } from "@/src/lib/prisma";
import { requireDriverSession } from "@/src/server/espace/driver-session";
import { fail, ok } from "@/src/server/espace/http";

export async function GET(req: NextRequest) {
  const session = await requireDriverSession(req);
  if (!session) return fail("Non autorisé.", 401);
  if (!session.permissions.includes("voir_paiements")) return fail("Accès non autorisé.", 403);

  const page = parsePage(req.nextUrl.searchParams.get("page"));
  const where = { chauffeurId: session.chauffeurId, deletedAt: null };
  const [total, items] = await Promise.all([
    prisma.paiementChauffeur.count({ where }),
    prisma.paiementChauffeur.findMany({
      where,
      orderBy: [{ datePaiement: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, mois: true, baseRecette: true, pourcentage: true, montant: true, datePaiement: true },
    }),
  ]);
  return ok({ page, pageSize: PAGE_SIZE, total, items });
}
