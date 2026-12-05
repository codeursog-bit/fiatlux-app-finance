import { NextRequest } from "next/server";
import { PAGE_SIZE, parsePage, todayInCongo } from "@/src/lib/espace";
import { prisma } from "@/src/lib/prisma";
import { requireDriverSession } from "@/src/server/espace/driver-session";
import { fail, ok } from "@/src/server/espace/http";

/** Recettes validées du chauffeur connecté. Réservé aux chauffeurs à qui l'administrateur a donné ce droit. */
export async function GET(req: NextRequest) {
  const session = await requireDriverSession(req);
  if (!session) return fail("Non autorisé.", 401);
  if (!session.permissions.includes("voir_recettes")) return fail("Accès non autorisé.", 403);

  const page = parsePage(req.nextUrl.searchParams.get("page"));
  const where = { chauffeurId: session.chauffeurId, deletedAt: null };
  const monthPrefix = todayInCongo().slice(0, 7);

  const [total, items, month] = await Promise.all([
    prisma.recette.count({ where }),
    prisma.recette.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, date: true, montantVerse: true, montantAttendu: true },
    }),
    prisma.recette.aggregate({
      where: { ...where, date: { startsWith: monthPrefix } },
      _sum: { montantVerse: true },
    }),
  ]);

  return ok({ page, pageSize: PAGE_SIZE, total, totalMois: month._sum.montantVerse ?? 0, items });
}
