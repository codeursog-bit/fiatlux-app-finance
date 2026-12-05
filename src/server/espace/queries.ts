import { prisma } from "@/src/lib/prisma";

/** Moto conduite par un chauffeur à une date donnée (pas seulement l'affectation actuelle). */
export async function motoForChauffeurAt(chauffeurId: string, date: string) {
  const aff = await prisma.affectation.findFirst({
    where: {
      chauffeurId,
      deletedAt: null,
      dateDebut: { lte: date },
      OR: [{ dateFin: null }, { dateFin: { gte: date } }],
    },
    orderBy: { dateDebut: "desc" },
  });
  if (!aff) return null;
  const moto = await prisma.moto.findUnique({ where: { id: aff.motoId } });
  return moto && !moto.deletedAt ? moto : null;
}
