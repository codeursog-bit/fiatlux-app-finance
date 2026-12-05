import { NextRequest } from "next/server";
import { PAGE_SIZE, parsePage } from "@/src/lib/espace";
import { prisma } from "@/src/lib/prisma";
import { requireAdminSession } from "@/src/server/auth/guard";
import { fail, ok } from "@/src/server/espace/http";
import { motoForChauffeurAt } from "@/src/server/espace/queries";

const STATUTS = new Set(["en_attente", "valide", "refuse"]);

/** Versements déclarés par les chauffeurs (administrateur uniquement). */
export async function GET(req: NextRequest) {
  const session = await requireAdminSession(req);
  if (!session) return fail("Non autorisé.", 401);

  const statutParam = req.nextUrl.searchParams.get("statut") ?? "en_attente";
  const page = parsePage(req.nextUrl.searchParams.get("page"));
  const where = STATUTS.has(statutParam) ? { statut: statutParam } : {};

  const [total, pending, rows] = await Promise.all([
    prisma.versementDeclare.count({ where }),
    prisma.versementDeclare.count({ where: { statut: "en_attente" } }),
    prisma.versementDeclare.findMany({
      where,
      orderBy: { declaredAt: statutParam === "en_attente" ? "asc" : "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  const chauffeurs = await prisma.chauffeur.findMany({
    where: { id: { in: Array.from(new Set(rows.map((r) => r.chauffeurId))) } },
    select: { id: true, nom: true, versementJournalier: true },
  });
  const byId = new Map(chauffeurs.map((c) => [c.id, c]));

  const items = await Promise.all(
    rows.map(async (r) => {
      const moto = await motoForChauffeurAt(r.chauffeurId, r.date);
      const c = byId.get(r.chauffeurId);
      return {
        id: r.id,
        chauffeurId: r.chauffeurId,
        chauffeurNom: c?.nom ?? "Chauffeur supprimé",
        versementJournalier: c?.versementJournalier ?? 0,
        motoPlaque: moto?.plaque ?? null,
        montant: r.montant,
        montantRecu: r.montantRecu,
        date: r.date,
        declaredAt: r.declaredAt.toISOString(),
        note: r.note,
        statut: r.statut,
        motif: r.motif,
      };
    })
  );

  return ok({ page, pageSize: PAGE_SIZE, total, pending, items });
}
