import { NextRequest } from "next/server";
import { todayInCongo } from "@/src/lib/espace";
import { prisma } from "@/src/lib/prisma";
import { requireDriverSession } from "@/src/server/espace/driver-session";
import { fail, ok } from "@/src/server/espace/http";
import { motoForChauffeurAt } from "@/src/server/espace/queries";

export async function GET(req: NextRequest) {
  const session = await requireDriverSession(req);
  if (!session) return fail("Non autorisé.", 401);

  const chauffeur = await prisma.chauffeur.findUnique({
    where: { id: session.chauffeurId },
    select: { nom: true, telephone: true, versementJournalier: true },
  });
  if (!chauffeur) return fail("Non autorisé.", 401);

  const moto = await motoForChauffeurAt(session.chauffeurId, todayInCongo());

  return ok({
    nom: chauffeur.nom,
    telephone: chauffeur.telephone,
    versementJournalier: chauffeur.versementJournalier,
    permissions: session.permissions,
    mustChangePassword: session.mustChangePassword,
    moto: moto ? { plaque: moto.plaque, marque: moto.marque, modele: moto.modele } : null,
  });
}
