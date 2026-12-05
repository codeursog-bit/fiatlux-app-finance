"use client";

import { useCallback, useEffect, useState } from "react";

const POLL_MS = 45_000;

/**
 * Nombre de versements déclarés par les chauffeurs et en attente de validation.
 * Interrogé toutes les 45 s tant que l'onglet est visible et qu'il y a du réseau ;
 * 0 en mode hors ligne ou local (sans serveur) : l'appli reste utilisable.
 */
export function usePendingVersements(): { pending: number; refresh: () => void } {
  const [pending, setPending] = useState(0);

  const refresh = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    try {
      const res = await fetch("/api/admin/versements/count", { cache: "no-store" });
      if (!res.ok) {
        setPending(0);
        return;
      }
      const data = (await res.json()) as { pending?: number };
      setPending(typeof data.pending === "number" ? data.pending : 0);
    } catch {
      // réseau indisponible : on garde la dernière valeur
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    window.addEventListener("motoparc-versements-changed", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
      window.removeEventListener("motoparc-versements-changed", onVisible);
    };
  }, [refresh]);

  return { pending, refresh: () => void refresh() };
}
