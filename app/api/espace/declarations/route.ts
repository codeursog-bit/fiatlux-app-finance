import { NextRequest } from "next/server";
import { declareSchema, PAGE_SIZE, parsePage, todayInCongo } from "@/src/lib/espace";
import { prisma } from "@/src/lib/prisma";
import { requireDriverSession } from "@/src/server/espace/driver-session";
import { fail, ok, readJson } from "@/src/server/espace/http";

const MAX_PENDING = 5;
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

/** Versements déclarés par le chauffeur connecté (et uniquement les siens). */
export async function GET(req: NextRequest) {
  const session = await requireDriverSession(req);
  if (!session) return fail("Non autorisé.", 401);

  const page = parsePage(req.nextUrl.searchParams.get("page"));
  const where = { chauffeurId: session.chauffeurId };
  const [total, items] = await Promise.all([
    prisma.versementDeclare.count({ where }),
    prisma.versementDeclare.findMany({
      where,
      orderBy: { declaredAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  return ok({
    page,
    pageSize: PAGE_SIZE,
    total,
    items: items.map((d) => ({
      id: d.id,
      montant: d.montant,
      montantRecu: d.montantRecu,
      date: d.date,
      declaredAt: d.declaredAt.toISOString(),
      note: d.note,
      statut: d.statut,
      motif: d.motif,
    })),
  });
}

/**
 * Déclare un versement. La date et l'heure viennent du serveur (jamais du téléphone),
 * et le chauffeur est celui de la session : impossible de déclarer pour quelqu'un d'autre.
 */
export async function POST(req: NextRequest) {
  const session = await requireDriverSession(req);
  if (!session) return fail("Non autorisé.", 401);
  if (session.mustChangePassword) {
    return fail("Changez d'abord votre mot de passe.", 403);
  }

  const parsed = declareSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Données invalides.", 400);

  const pending = await prisma.versementDeclare.count({
    where: { chauffeurId: session.chauffeurId, statut: "en_attente" },
  });
  if (pending >= MAX_PENDING) {
    return fail(
      "Vous avez déjà plusieurs versements en attente de validation. Attendez la confirmation de votre responsable.",
      429
    );
  }

  const now = new Date();
  const duplicate = await prisma.versementDeclare.findFirst({
    where: {
      chauffeurId: session.chauffeurId,
      montant: parsed.data.montant,
      declaredAt: { gte: new Date(now.getTime() - DUPLICATE_WINDOW_MS) },
    },
  });
  if (duplicate) {
    return fail("Ce versement vient déjà d'être déclaré. Ne le saisissez pas deux fois.", 409);
  }

  const created = await prisma.versementDeclare.create({
    data: {
      chauffeurId: session.chauffeurId,
      montant: parsed.data.montant,
      date: todayInCongo(now),
      declaredAt: now,
      note: parsed.data.note?.trim() || null,
    },
  });

  return ok({ id: created.id, date: created.date, declaredAt: created.declaredAt.toISOString() }, 201);
}
