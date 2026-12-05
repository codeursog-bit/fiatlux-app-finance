"use client";

import { HardDrive, KeyRound, Lock, WifiOff } from "lucide-react";
import { BrandLogo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  enableLocalOfflineMode,
  getClientAuthSnapshot,
  saveServerLoginProfile,
} from "@/src/lib/auth-client";
import { useOnlineStatus } from "@/src/lib/hooks/useOnlineStatus";
import { syncNow } from "@/src/lib/sync";

export default function ConnexionPage() {
  const router = useRouter();
  const isOnline = useOnlineStatus();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [databaseConfigured, setDatabaseConfigured] = useState<boolean | null>(null);

  // Mode local autonome (quand aucun serveur PostgreSQL n'est configuré ou hors ligne)
  const [showLocalSetup, setShowLocalSetup] = useState(false);
  const [localName, setLocalName] = useState("Propriétaire");
  const [localPin, setLocalPin] = useState("");
  const [localPinConfirm, setLocalPinConfirm] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [hasExistingPin, setHasExistingPin] = useState(false);

  useEffect(() => {
    const tel = new URLSearchParams(window.location.search).get("tel");
    if (tel && /^[0-9+ ]{6,20}$/.test(tel)) setEmail(tel);
  }, []);

  useEffect(() => {
    let active = true;
    if (navigator.onLine) {
      fetch("/api/espace/me", { cache: "no-store" })
        .then((r) => {
          if (active && r.ok) router.replace("/espace");
        })
        .catch(() => undefined);
    }
    void getClientAuthSnapshot().then((snap) => {
      if (!active) return;
      if (snap.unlocked) {
        router.replace("/");
        return;
      }
      setHasExistingPin(snap.hasPin && Boolean(snap.profile));
    });

    if (navigator.onLine) {
      fetch("/api/auth/status")
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { databaseConfigured?: boolean } | null) => {
          if (!active || !data) return;
          const configured = Boolean(data.databaseConfigured);
          setDatabaseConfigured(configured);
          if (!configured) {
            setShowLocalSetup(true);
          }
        })
        .catch(() => {
          if (active) setDatabaseConfigured(false);
        });
    }
    return () => {
      active = false;
    };
  }, [router]);

  const handleServerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    // Une seule page de connexion : un numéro de téléphone = chauffeur, une adresse e-mail = administrateur
    if (!email.includes("@")) {
      if (!isOnline) {
        setServerError("Connexion internet indisponible.");
        return;
      }
      setLoading(true);
      try {
        const res = await fetch("/api/espace/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ identifiant: email, password }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          setServerError(data.error || "Identifiant ou mot de passe incorrect.");
          return;
        }
        router.replace("/espace");
      } catch {
        setServerError("Serveur inaccessible pour le moment.");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!isOnline) {
      setServerError(
        "Connexion internet indisponible. Utilisez votre code PIN ou le mode local hors ligne."
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, password }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        user?: { email: string; name: string };
        error?: string;
      };

      if (!res.ok || !data.user) {
        setServerError(
          data.error || "Impossible de vous connecter. Vérifiez vos identifiants."
        );
        return;
      }

      await saveServerLoginProfile({
        email: data.user.email,
        name: data.user.name,
      });
      toast.success("Connexion réussie.");
      void syncNow({ manual: true });
      router.replace("/");
    } catch {
      setServerError("Serveur inaccessible pour le moment.");
    } finally {
      setLoading(false);
    }
  };

  const handleLocalStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!/^\d{4,6}$/.test(localPin)) {
      setLocalError("Le code PIN doit contenir entre 4 et 6 chiffres.");
      return;
    }
    if (localPin !== localPinConfirm) {
      setLocalError("Les deux codes PIN ne correspondent pas.");
      return;
    }
    setLoading(true);
    try {
      await enableLocalOfflineMode(localName, localPin);
      toast.success("Espace local initialisé et protégé par votre PIN.");
      router.replace("/");
    } catch {
      setLocalError("Impossible d'initialiser le stockage local.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-dvh flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 py-10">
      <ThemeToggle className="absolute right-4 top-4" />
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md space-y-5"
      >
        <div className="flex flex-col items-center text-center">
          <BrandLogo className="h-40 w-auto" />
          <h1 className="sr-only">FIAT LUX services</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Gestion de flotte et rentabilité · Espace propriétaire
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
          {!isOnline && (
            <div className="flex items-center gap-2.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>Vous êtes hors ligne. Seul l&apos;accès local par PIN est disponible.</span>
            </div>
          )}

          {hasExistingPin && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 flex items-center justify-between gap-3">
              <div className="text-xs text-emerald-900 dark:text-emerald-200">
                Un coffre local existe déjà sur cet appareil.
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => router.replace("/")}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Déverrouiller par PIN</span>
              </Button>
            </div>
          )}

          {!showLocalSetup ? (
            <form onSubmit={handleServerLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="login-email">E-mail ou numéro de téléphone</Label>
                <Input
                  id="login-email"
                  type="text"
                  inputMode="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="E-mail (admin) ou 06 600 00 00 (chauffeur)"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-password">Mot de passe</Label>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                />
              </div>

              {serverError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300"
                >
                  {serverError}
                </p>
              )}

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={loading}
              >
                <KeyRound className="h-4 w-4" />
                <span>{loading ? "Connexion..." : "Se connecter"}</span>
              </Button>
            </form>
          ) : (
            <form onSubmit={handleLocalStart} className="space-y-4">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                {databaseConfigured === false
                  ? "Aucun serveur PostgreSQL n'est raccordé pour le moment. Créez un code PIN pour travailler 100 % hors ligne sur cet appareil."
                  : "Initialisez cet appareil en mode autonome hors ligne. Vous pourrez le raccorder au serveur plus tard."}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="local-name">Nom de l&apos;activité ou du propriétaire</Label>
                <Input
                  id="local-name"
                  value={localName}
                  onChange={(e) => setLocalName(e.target.value)}
                  placeholder="Propriétaire"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="local-pin">Code PIN (4-6 chiffres)</Label>
                  <Input
                    id="local-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={localPin}
                    onChange={(e) => setLocalPin(e.target.value.replace(/\D/g, ""))}
                    placeholder="Ex. 1234"
                    className="font-mono tracking-widest"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="local-pin-confirm">Confirmer le PIN</Label>
                  <Input
                    id="local-pin-confirm"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={localPinConfirm}
                    onChange={(e) =>
                      setLocalPinConfirm(e.target.value.replace(/\D/g, ""))
                    }
                    placeholder="Répéter"
                    className="font-mono tracking-widest"
                    required
                  />
                </div>
              </div>

              {localError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-red-600 dark:text-red-400"
                >
                  {localError}
                </p>
              )}

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={loading}
              >
                <HardDrive className="h-4 w-4" />
                <span>
                  {loading ? "Initialisation..." : "Démarrer en mode local"}
                </span>
              </Button>
            </form>
          )}

          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 text-center">
            <button
              type="button"
              onClick={() => {
                setShowLocalSetup((v) => !v);
                setServerError(null);
                setLocalError(null);
              }}
              className="min-h-[40px] px-3 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 underline-offset-4 hover:underline cursor-pointer"
            >
              {showLocalSetup
                ? "Se connecter à un serveur PostgreSQL"
                : "Démarrer sans serveur (mode local hors ligne)"}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
