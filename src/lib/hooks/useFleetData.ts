"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { db, getMeta } from "@/src/lib/db";
import { DEFAULT_APP_SETTINGS, type AppSettings } from "@/src/lib/types";

export const EMPTY_LIST: never[] = [];

export function useMotos() {
  return useLiveQuery(
    () =>
      db.motos
        .filter((m) => !m.deletedAt)
        .toArray()
        .then((items) =>
          items.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        ),
    []
  );
}

export function useMoto(id: string | undefined) {
  return useLiveQuery(async () => {
    if (!id) return undefined;
    const item = await db.motos.get(id);
    return item && !item.deletedAt ? item : null;
  }, [id]);
}

export function useChauffeurs() {
  return useLiveQuery(
    () =>
      db.chauffeurs
        .filter((c) => !c.deletedAt)
        .toArray()
        .then((items) => items.sort((a, b) => a.nom.localeCompare(b.nom, "fr"))),
    []
  );
}

export function useChauffeur(id: string | undefined) {
  return useLiveQuery(async () => {
    if (!id) return undefined;
    const item = await db.chauffeurs.get(id);
    return item && !item.deletedAt ? item : null;
  }, [id]);
}

export function useAffectations() {
  return useLiveQuery(
    () =>
      db.affectations
        .filter((a) => !a.deletedAt)
        .toArray()
        .then((items) =>
          items.sort((a, b) => b.dateDebut.localeCompare(a.dateDebut))
        ),
    []
  );
}

export function useRecettes() {
  return useLiveQuery(
    () =>
      db.recettes
        .filter((r) => !r.deletedAt)
        .toArray()
        .then((items) =>
          items.sort(
            (a, b) =>
              b.date.localeCompare(a.date) ||
              b.createdAt.localeCompare(a.createdAt)
          )
        ),
    []
  );
}

export function useDepenses() {
  return useLiveQuery(
    () =>
      db.depenses
        .filter((d) => !d.deletedAt)
        .toArray()
        .then((items) =>
          items.sort(
            (a, b) =>
              b.date.localeCompare(a.date) ||
              b.createdAt.localeCompare(a.createdAt)
          )
        ),
    []
  );
}

export function usePannes() {
  return useLiveQuery(
    () =>
      db.pannes
        .filter((p) => !p.deletedAt)
        .toArray()
        .then((items) =>
          items.sort(
            (a, b) =>
              b.dateDebut.localeCompare(a.dateDebut) ||
              b.createdAt.localeCompare(a.createdAt)
          )
        ),
    []
  );
}

export function usePendingOutboxCount(): number {
  const count = useLiveQuery(() => db.outbox.count(), []);
  return count ?? 0;
}

export function useQuarantine() {
  return useLiveQuery(() => db.quarantine.orderBy("createdAt").toArray(), []);
}

export function useDemoMode(): boolean {
  const demo = useLiveQuery(() => getMeta<boolean>("demoMode", false), []);
  return demo ?? false;
}

export function useAppSettings(): AppSettings {
  const settings = useLiveQuery(
    () => getMeta<AppSettings>("appSettings", DEFAULT_APP_SETTINGS),
    []
  );
  if (!settings) return DEFAULT_APP_SETTINGS;
  // Ancien nom par défaut : remplacé par le nom de l'entreprise
  return settings.businessName === "MotoParc"
    ? { ...settings, businessName: DEFAULT_APP_SETTINGS.businessName }
    : settings;
}

export function usePaiements() {
  return useLiveQuery(
    () =>
      db.paiementsChauffeur
        .filter((p) => !p.deletedAt)
        .toArray()
        .then((items) =>
          items.sort(
            (a, b) =>
              b.datePaiement.localeCompare(a.datePaiement) ||
              b.createdAt.localeCompare(a.createdAt)
          )
        ),
    []
  );
}

export function useFondsMouvements() {
  return useLiveQuery(
    () =>
      db.fondsMouvements
        .filter((f) => !f.deletedAt)
        .toArray()
        .then((items) =>
          items.sort(
            (a, b) =>
              b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
          )
        ),
    []
  );
}
