import { db } from "@/src/lib/db";
import { outboxPut } from "@/src/lib/outbox";
import type { Depense, Moto, Panne, PanneStatut } from "@/src/lib/types";

export type PanneCreateInput = Omit<
  Panne,
  "id" | "createdAt" | "updatedAt" | "deletedAt" | "syncStatus"
>;

/**
 * Identifiant déterministe de la dépense « réparation » liée à une panne.
 * Deux appareils qui créent cette dépense hors ligne produisent le même identifiant :
 * après synchronisation il n'y en a qu'une seule (au lieu de deux qui doubleraient le coût).
 * Le reste de l'UUID (version, variante) est conservé donc l'identifiant reste valide.
 */
export function linkedDepenseId(panneId: string): string {
  return `d0e0${panneId.slice(4)}`;
}

async function setMotoStatut(
  motoId: string,
  statut: Moto["statut"],
  now: string
): Promise<void> {
  const moto = await db.motos.get(motoId);
  if (!moto || moto.deletedAt || moto.statut === "vendue" || moto.statut === statut) {
    return;
  }
  const updated: Moto = { ...moto, statut, updatedAt: now, syncStatus: "pending" };
  await db.motos.put(updated);
  await outboxPut({
    table: "motos",
    recordId: moto.id,
    operation: "update",
    payload: updated,
    tentative: 0,
    lastError: null,
    createdAt: now,
  });
}

/**
 * Garde la dépense « réparation » alignée sur la panne :
 * coût réel > 0 → dépense présente et à jour ; sinon (ou panne supprimée) → dépense supprimée.
 * À appeler dans une transaction incluant db.depenses et db.outbox.
 */
async function syncLinkedDepense(panne: Panne, now: string): Promise<void> {
  const depId = linkedDepenseId(panne.id);
  const existing = await db.depenses.get(depId);
  const shouldExist =
    !panne.deletedAt && panne.coutReel != null && panne.coutReel > 0;

  if (shouldExist) {
    const date = panne.dateFin ?? panne.dateDebut;
    const note = `Réparation panne : ${panne.description}`;
    const montant = panne.coutReel as number;

    if (existing) {
      const upToDate =
        !existing.deletedAt &&
        existing.montant === montant &&
        existing.date === date &&
        existing.note === note &&
        existing.motoId === panne.motoId;
      if (upToDate) return;
      const updDep: Depense = {
        ...existing,
        motoId: panne.motoId,
        montant,
        date,
        note,
        deletedAt: null,
        updatedAt: now,
        syncStatus: "pending",
      };
      await db.depenses.put(updDep);
      await outboxPut({
        table: "depenses",
        recordId: updDep.id,
        operation: "update",
        payload: updDep,
        tentative: 0,
        lastError: null,
        createdAt: now,
      });
    } else {
      const newDep: Depense = {
        id: depId,
        motoId: panne.motoId,
        panneId: panne.id,
        categorie: "reparation",
        montant,
        date,
        note,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: "pending",
      };
      await db.depenses.add(newDep);
      await outboxPut({
        table: "depenses",
        recordId: newDep.id,
        operation: "create",
        payload: newDep,
        tentative: 0,
        lastError: null,
        createdAt: now,
      });
    }
    return;
  }

  if (existing && !existing.deletedAt) {
    const removed: Depense = {
      ...existing,
      deletedAt: now,
      updatedAt: now,
      syncStatus: "pending",
    };
    await db.depenses.put(removed);
    await outboxPut({
      table: "depenses",
      recordId: removed.id,
      operation: "delete",
      payload: removed,
      tentative: 0,
      lastError: null,
      createdAt: now,
    });
  }
}

export const pannesRepo = {
  async list(): Promise<Panne[]> {
    const items = await db.pannes.filter((p) => !p.deletedAt).toArray();
    return items.sort(
      (a, b) =>
        b.dateDebut.localeCompare(a.dateDebut) ||
        b.createdAt.localeCompare(a.createdAt)
    );
  },

  async getById(id: string): Promise<Panne | undefined> {
    const item = await db.pannes.get(id);
    return item && !item.deletedAt ? item : undefined;
  },

  async create(
    input: PanneCreateInput,
    options?: { setMotoEnPanne?: boolean }
  ): Promise<Panne> {
    const now = new Date().toISOString();
    const panne: Panne = {
      id: crypto.randomUUID(),
      motoId: input.motoId,
      dateDebut: input.dateDebut,
      dateFin: input.dateFin ?? null,
      description: input.description.trim(),
      coutEstime: Math.round(input.coutEstime),
      coutReel: input.coutReel != null ? Math.round(input.coutReel) : null,
      statut: input.statut,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    };

    await db.transaction("rw", db.pannes, db.motos, db.depenses, db.outbox, async () => {
      await db.pannes.add(panne);
      await outboxPut({
        table: "pannes",
        recordId: panne.id,
        operation: "create",
        payload: panne,
        tentative: 0,
        lastError: null,
        createdAt: now,
      });

      if (options?.setMotoEnPanne !== false && panne.statut !== "resolue") {
        await setMotoStatut(panne.motoId, "en_panne", now);
      }
      await syncLinkedDepense(panne, now);
    });

    return panne;
  },

  async update(
    id: string,
    patch: Partial<{
      dateDebut: string;
      dateFin: string | null;
      description: string;
      coutEstime: number;
      coutReel: number | null;
      statut: PanneStatut;
    }>,
    options?: { setMotoEnService?: boolean }
  ): Promise<Panne> {
    const now = new Date().toISOString();
    let updated!: Panne;

    await db.transaction("rw", db.pannes, db.motos, db.depenses, db.outbox, async () => {
      const existing = await db.pannes.get(id);
      if (!existing) throw new Error("Panne introuvable.");

      updated = {
        ...existing,
        ...patch,
        ...(patch.description !== undefined
          ? { description: patch.description.trim() }
          : {}),
        ...(patch.coutEstime !== undefined
          ? { coutEstime: Math.round(patch.coutEstime) }
          : {}),
        ...(patch.coutReel !== undefined
          ? { coutReel: patch.coutReel != null ? Math.round(patch.coutReel) : null }
          : {}),
        updatedAt: now,
        syncStatus: "pending",
      };

      await db.pannes.put(updated);
      await outboxPut({
        table: "pannes",
        recordId: id,
        operation: "update",
        payload: updated,
        tentative: 0,
        lastError: null,
        createdAt: now,
      });

      await syncLinkedDepense(updated, now);

      // Une panne rouverte remet la moto en panne
      if (existing.statut === "resolue" && updated.statut !== "resolue") {
        await setMotoStatut(updated.motoId, "en_panne", now);
      }

      if (updated.statut === "resolue" && options?.setMotoEnService) {
        const otherOpenPanne = await db.pannes
          .filter(
            (p) =>
              !p.deletedAt &&
              p.id !== id &&
              p.motoId === updated.motoId &&
              p.statut !== "resolue"
          )
          .first();
        if (!otherOpenPanne) {
          await setMotoStatut(updated.motoId, "en_service", now);
        }
      }
    });

    return updated;
  },

  /** Supprime la panne ET la dépense « réparation » qui en découlait. */
  async softDelete(id: string): Promise<Panne> {
    const now = new Date().toISOString();
    let deleted!: Panne;

    await db.transaction("rw", db.pannes, db.depenses, db.outbox, async () => {
      const existing = await db.pannes.get(id);
      if (!existing) throw new Error("Enregistrement introuvable.");
      deleted = { ...existing, deletedAt: now, updatedAt: now, syncStatus: "pending" };
      await db.pannes.put(deleted);
      await outboxPut({
        table: "pannes",
        recordId: id,
        operation: "delete",
        payload: deleted,
        tentative: 0,
        lastError: null,
        createdAt: now,
      });
      await syncLinkedDepense(deleted, now);
    });

    return deleted;
  },
};
