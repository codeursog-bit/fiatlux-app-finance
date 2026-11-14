import { outboxPut } from "@/src/lib/outbox";
import { db } from "@/src/lib/db";
import {
  txCreate,
  txSoftDelete,
  txUpdate,
} from "@/src/lib/repositories/base";
import type { Affectation } from "@/src/lib/types";

export type AffectationCreateInput = Omit<
  Affectation,
  "id" | "createdAt" | "updatedAt" | "deletedAt" | "syncStatus"
>;
export type AffectationUpdateInput = Partial<AffectationCreateInput>;

export const affectationsRepo = {
  async list(): Promise<Affectation[]> {
    const items = await db.affectations.filter((a) => !a.deletedAt).toArray();
    return items.sort((a, b) => b.dateDebut.localeCompare(a.dateDebut));
  },

  async getById(id: string): Promise<Affectation | undefined> {
    const item = await db.affectations.get(id);
    return item && !item.deletedAt ? item : undefined;
  },

  async create(input: AffectationCreateInput): Promise<Affectation> {
    return txCreate("affectations", db.affectations, input);
  },

  async update(id: string, patch: AffectationUpdateInput): Promise<Affectation> {
    return txUpdate("affectations", db.affectations, id, patch);
  },

  async softDelete(id: string): Promise<Affectation> {
    return txSoftDelete("affectations", db.affectations, id);
  },

  /**
   * Affecte un chauffeur à une moto de manière atomique :
   * - Clôt l'affectation active précédente de la moto (dateFin = dateDebut)
   * - Clôt l'affectation active précédente du chauffeur (dateFin = dateDebut)
   * - Crée la nouvelle affectation active (dateFin = null)
   */
  async assign(params: {
    motoId: string;
    chauffeurId: string;
    dateDebut: string;
  }): Promise<{
    created: Affectation;
    closedCount: number;
  }> {
    const now = new Date().toISOString();
    let created!: Affectation;
    let closedCount = 0;

    await db.transaction("rw", db.affectations, db.outbox, async () => {
      const activeList = await db.affectations
        .filter((a) => !a.deletedAt && a.dateFin === null)
        .toArray();

      for (const active of activeList) {
        if (
          active.motoId === params.motoId ||
          active.chauffeurId === params.chauffeurId
        ) {
          const closed: Affectation = {
            ...active,
            dateFin: params.dateDebut,
            updatedAt: now,
            syncStatus: "pending",
          };
          await db.affectations.put(closed);
          await outboxPut({
            table: "affectations",
            recordId: closed.id,
            operation: "update",
            payload: closed,
            tentative: 0,
            lastError: null,
            createdAt: now,
          });
          closedCount++;
        }
      }

      created = {
        id: crypto.randomUUID(),
        motoId: params.motoId,
        chauffeurId: params.chauffeurId,
        dateDebut: params.dateDebut,
        dateFin: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: "pending",
      };

      await db.affectations.add(created);
      await outboxPut({
        table: "affectations",
        recordId: created.id,
        operation: "create",
        payload: created,
        tentative: 0,
        lastError: null,
        createdAt: now,
      });
    });

    return { created, closedCount };
  },

  async closeActiveForMoto(motoId: string, dateFin: string): Promise<void> {
    const now = new Date().toISOString();
    await db.transaction("rw", db.affectations, db.outbox, async () => {
      const activeList = await db.affectations
        .filter((a) => !a.deletedAt && a.dateFin === null && a.motoId === motoId)
        .toArray();
      for (const active of activeList) {
        const closed: Affectation = {
          ...active,
          dateFin,
          updatedAt: now,
          syncStatus: "pending",
        };
        await db.affectations.put(closed);
        await outboxPut({
          table: "affectations",
          recordId: closed.id,
          operation: "update",
          payload: closed,
          tentative: 0,
          lastError: null,
          createdAt: now,
        });
      }
    });
  },

  /**
   * Après une synchronisation, deux appareils ont pu affecter la même moto (ou le même
   * chauffeur) hors ligne : il ne doit rester qu'une seule affectation active.
   * La plus récente est conservée, les autres sont clôturées. La règle est déterministe,
   * donc tous les appareils font le même choix et convergent.
   */
  async repairActiveConflicts(): Promise<number> {
    const now = new Date().toISOString();
    let fixed = 0;

    await db.transaction("rw", db.affectations, db.outbox, async () => {
      for (const key of ["motoId", "chauffeurId"] as const) {
        const active = await db.affectations
          .filter((a) => !a.deletedAt && a.dateFin === null)
          .toArray();
        const groups = new Map<string, Affectation[]>();
        for (const a of active) {
          const list = groups.get(a[key]) ?? [];
          list.push(a);
          groups.set(a[key], list);
        }
        for (const list of groups.values()) {
          if (list.length < 2) continue;
          list.sort(
            (x, y) =>
              y.dateDebut.localeCompare(x.dateDebut) ||
              y.createdAt.localeCompare(x.createdAt) ||
              y.id.localeCompare(x.id)
          );
          const keeper = list[0];
          for (const other of list.slice(1)) {
            const closed: Affectation = {
              ...other,
              dateFin: keeper.dateDebut,
              updatedAt: now,
              syncStatus: "pending",
            };
            await db.affectations.put(closed);
            await outboxPut({
              table: "affectations",
              recordId: closed.id,
              operation: "update",
              payload: closed,
              tentative: 0,
              lastError: null,
              createdAt: now,
            });
            fixed++;
          }
        }
      }
    });

    return fixed;
  },
};

