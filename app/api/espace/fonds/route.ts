import { NextRequest } from "next/server";
import { PAGE_SIZE, parsePage } from "@/src/lib/espace";
import { prisma } from "@/src/lib/prisma";
import { requireDriverSession } from "@/src/server/espace/driver-session";
import { fail, ok } from "@/src/server/espace/http";

export async function GET(req: NextRequest) {
  const session = await requireDriverSession(req);
  if (!session) return fail("Non autorisé.", 401);
  if (!session.permissions.includes("voir_fonds")) return fail("Accès non autorisé.", 403);

  const page = parsePage(req.nextUrl.searchParams.get("page"));
  const where = { chauffeurId: session.chauffeurId, deletedAt: null };
  const [total, items, grouped] = await Promise.all([
    prisma.fondsMouvement.count({ where }),
    prisma.fondsMouvement.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, type: true, montant: true, date: true, note: true },
    }),
    prisma.fondsMouvement.groupBy({ by: ["type"], where, _sum: { montant: true } }),
  ]);
  const sum = (t: string) => grouped.find((g) => g.type === t)?._sum.montant ?? 0;
  return ok({
    page,
    pageSize: PAGE_SIZE,
    total,
    solde: sum("dotation") - sum("achat") - sum("retour"),
    items,
  });
}
