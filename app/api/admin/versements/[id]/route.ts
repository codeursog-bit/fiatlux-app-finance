import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { decisionSchema } from "@/src/lib/espace";
import { prisma } from "@/src/lib/prisma";
import type { SyncChangeEnvelope } from "@/src/lib/types";
import { syncChangeEnvelopeSchema } from "@/src/lib/validation";
import { requireAdminSession } from "@/src/server/auth/guard";
import { fail, ok, readJson } from "@/src/server/espace/http";
import { motoForChauffeurAt } from "@/src/server/espace/queries";
import { applyChangesInTx } from "@/src/server/sync/apply";
import type { TxLike } from "@/src/server/sync/tables";

class ConflictError extends Error {}

/**
 * Valide ou refuse un versement déclaré.
 * Validation = la recette est créée dans la même transaction que le changement de statut
 * (et publiée dans le journal de synchro : elle arrive sur tous les appareils de l'administrateur).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireAdminSession(req);
  if (!session) return fail("Non autorisé.", 401);

  const { id } = await params;
  const parsed = decisionSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Données invalides.", 400);

  const versement = await prisma.versementDeclare.findUnique({ where: { id } });
  if (!versement) return fail("Versement introuvable.", 404);
  if (versement.statut !== "en_attente") {
    return fail("Ce versement a déjà été traité.", 409);
  }

  const now = new Date();

  if (parsed.data.action === "refuser") {
    const res = await prisma.versementDeclare.updateMany({
      where: { id, statut: "en_attente" },
      data: { statut: "refuse", motif: parsed.data.motif, decidedAt: now },
    });
    if (res.count === 0) return fail("Ce versement a déjà été traité.", 409);
    return ok({ ok: true, statut: "refuse" });
  }

  // --- Validation ---
  const chauffeur = await prisma.chauffeur.findUnique({ where: { id: versement.chauffeurId } });
  if (!chauffeur || chauffeur.deletedAt) return fail("Chauffeur introuvable.", 404);

  const moto = await motoForChauffeurAt(versement.chauffeurId, versement.date);
  if (!moto) {
    return fail(
      `Aucune moto n'est affectée à ${chauffeur.nom} à la date du ${versement.date}. Affectez-lui une moto, puis validez.`,
      422
    );
  }

  const montantRecu = parsed.data.montantRecu ?? versement.montant;
  const recetteId = randomUUID();
  const nowIso = now.toISOString();
  const envelope = {
    table: "recettes" as const,
    record: {
      id: recetteId,
      motoId: moto.id,
      chauffeurId: chauffeur.id,
      date: versement.date,
      montantVerse: montantRecu,
      montantAttendu: chauffeur.versementJournalier,
      note:
        montantRecu !== versement.montant
          ? `Versement déclaré (${versement.montant} FCFA), reçu : ${montantRecu} FCFA`
          : "Versement déclaré par le chauffeur et validé",
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
      syncStatus: "synced",
    },
  };
  const check = syncChangeEnvelopeSchema.safeParse(envelope);
  if (!check.success) return fail("Montant invalide.", 400);

  try {
    await prisma.$transaction(
      async (tx) => {
        const claimed = await tx.versementDeclare.updateMany({
          where: { id, statut: "en_attente" },
          data: { statut: "valide", montantRecu, decidedAt: now, recetteId },
        });
        if (claimed.count === 0) throw new ConflictError();
        await applyChangesInTx(
          tx as unknown as TxLike,
          [check.data as unknown as SyncChangeEnvelope],
          "validation-versement",
          now
        );
      },
      { maxWait: 10_000, timeout: 30_000 }
    );
  } catch (err) {
    if (err instanceof ConflictError) return fail("Ce versement a déjà été traité.", 409);
    console.error("[validation versement]", err);
    return fail("Validation impossible pour le moment. Réessayez.", 500);
  }

  return ok({ ok: true, statut: "valide", recetteId, motoPlaque: moto.plaque });
}
