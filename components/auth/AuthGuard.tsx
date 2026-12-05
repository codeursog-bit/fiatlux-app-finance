"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PinLockScreen } from "@/components/auth/PinLockScreen";
import { PinSetupPrompt } from "@/components/auth/PinSetupPrompt";
import { AppShell } from "@/components/layout/AppShell";
import {
  type ClientAuthSnapshot,
  getClientAuthSnapshot,
  setSessionUnlockedFlag,
} from "@/src/lib/auth-client";
import { useAppSettings } from "@/src/lib/hooks/useFleetData";
import { initSyncEngine, syncNow } from "@/src/lib/sync";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const settings = useAppSettings();
  const [snapshot, setSnapshot] = useState<ClientAuthSnapshot | null>(null);

  // L'espace chauffeur a sa propre connexion : jamais de profil local, de PIN ni de synchro de la base complète
  const isEspace = (pathname ?? "").startsWith("/espace");
  const isAuthRoute = pathname === "/connexion" || isEspace;

  // Pas de profil administrateur sur cet appareil : un chauffeur déjà connecté va à son espace,
  // tout le monde d'autre passe par la page de connexion unique.
  const routeUnauthenticated = useCallback(async () => {
    if (typeof navigator !== "undefined" && navigator.onLine) {
      try {
        const res = await fetch("/api/espace/me", { cache: "no-store" });
        if (res.ok) {
          router.replace("/espace");
          return;
        }
      } catch {
        // réseau indisponible : retour à la connexion
      }
    }
    router.replace("/connexion");
  }, [router]);

  const refreshSnapshot = useCallback(async () => {
    const snap = await getClientAuthSnapshot();
    setSnapshot(snap);
    if (!snap.profile && pathname !== "/connexion" && !isEspace) {
      void routeUnauthenticated();
    }
  }, [pathname, router, isEspace, routeUnauthenticated]);

  useEffect(() => {
    let active = true;
    void getClientAuthSnapshot().then((snap) => {
      if (!active) return;
      setSnapshot(snap);
      if (!snap.profile && pathname !== "/connexion" && !isEspace) {
        void routeUnauthenticated();
      }
    });
    const handler = () => void refreshSnapshot();
    window.addEventListener("motoparc-auth-changed", handler);
    return () => {
      active = false;
      window.removeEventListener("motoparc-auth-changed", handler);
    };
  }, [pathname, router, refreshSnapshot, isEspace, routeUnauthenticated]);

  // Démarrage du moteur de synchro et surveillance d'inactivité quand déverrouillé
  useEffect(() => {
    if (!snapshot?.unlocked || isAuthRoute) return;

    const cleanupSync = initSyncEngine();
    void syncNow();

    const minutes = settings.autoLockMinutes;
    if (!minutes || minutes <= 0) {
      return cleanupSync;
    }

    const timeoutMs = minutes * 60_000;
    let timer = window.setTimeout(() => {
      setSessionUnlockedFlag(false);
    }, timeoutMs);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setSessionUnlockedFlag(false);
      }, timeoutMs);
    };

    const events = ["pointerdown", "keydown", "touchstart", "scroll"];
    for (const ev of events) {
      window.addEventListener(ev, resetTimer, { passive: true });
    }

    return () => {
      cleanupSync();
      window.clearTimeout(timer);
      for (const ev of events) {
        window.removeEventListener(ev, resetTimer);
      }
    };
  }, [snapshot?.unlocked, isAuthRoute, settings.autoLockMinutes]);

  if (isAuthRoute) {
    return <>{children}</>;
  }

  if (!snapshot) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
      </div>
    );
  }

  if (!snapshot.profile) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
      </div>
    );
  }

  if (!snapshot.unlocked) {
    if (snapshot.hasPin) {
      return (
        <PinLockScreen
          ownerName={snapshot.profile.name}
          onUnlocked={() => void refreshSnapshot()}
        />
      );
    }
    // Pas de PIN configuré alors que le profil est là (ex. premier accès serveur sans PIN)
    return (
      <div className="min-h-dvh bg-slate-50 dark:bg-slate-950">
        <PinSetupPrompt
          open={true}
          onCompleted={() => {
            setSessionUnlockedFlag(true);
            void refreshSnapshot();
          }}
        />
      </div>
    );
  }

  return (
    <AppShell>
      <PinSetupPrompt
        open={!snapshot.hasPin}
        onCompleted={() => void refreshSnapshot()}
      />
      {children}
    </AppShell>
  );
}
