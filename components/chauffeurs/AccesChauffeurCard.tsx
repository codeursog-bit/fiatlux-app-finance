"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  DRIVER_PERMISSIONS,
  DRIVER_PERMISSION_LABELS,
  type DriverPermission,
} from "@/src/lib/espace";
import type { Chauffeur } from "@/src/lib/types";

interface AccessResponse {
  synced: boolean;
  identifiant?: string;
  account: {
    username: string;
    active: boolean;
    mustChangePassword: boolean;
    permissions: DriverPermission[];
    lastLoginAt: string | null;
  } | null;
}

/** Accès du chauffeur à son espace : création du compte, droits de visibilité, activation. Nécessite le serveur. */
export function AccesChauffeurCard({ chauffeur }: { chauffeur: Chauffeur }) {
  const [info, setInfo] = useState<AccessResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [permissions, setPermissions] = useState<DriverPermission[]>([]);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastPassword, setLastPassword] = useState("");
  const [includePassword, setIncludePassword] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch(`/api/admin/chauffeurs/${chauffeur.id}/acces`, { cache: "no-store" });
      if (!res.ok) {
        setLoadError(
          res.status === 401
            ? "Connectez-vous au serveur pour gérer l'accès du chauffeur."
            : "Le serveur n'est pas joignable pour le moment."
        );
        return;
      }
      const data = (await res.json()) as AccessResponse;
      setInfo(data);
      if (data.account) {
        setPermissions(data.account.permissions);
        setActive(data.account.active);
      }
    } catch {
      setLoadError("Cette section demande une connexion au serveur.");
    }
  }, [chauffeur.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = (p: DriverPermission) =>
    setPermissions((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));

  const save = async () => {
    setErrorMsg(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/chauffeurs/${chauffeur.id}/acces`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          permissions,
          active,
          ...(password ? { password } : {}),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; created?: boolean };
      if (!res.ok) {
        setErrorMsg(body.error ?? "Enregistrement impossible.");
        return;
      }
      toast.success(body.created ? "Accès créé" : "Accès mis à jour");
      if (password) setLastPassword(password);
      setPassword("");
      await load();
    } catch {
      setErrorMsg("Réseau indisponible. Réessayez.");
    } finally {
      setSaving(false);
    }
  };

  const account = info?.account ?? null;

  // Lien unique de connexion (le même pour tous) : le numéro est pré-rempli, le rôle décide de la page d'arrivée
  const loginId = account?.username ?? info?.identifiant ?? "";
  const loginLink =
    typeof window !== "undefined" ? `${window.location.origin}/connexion?tel=${loginId}` : "";

  const shareMessage = () =>
    [
      `Bonjour ${chauffeur.nom}, voici ton accès à l'espace chauffeur FIAT LUX services :`,
      loginLink,
      `Identifiant : ton numéro de téléphone (${loginId}).`,
      includePassword && lastPassword
        ? `Mot de passe provisoire : ${lastPassword}`
        : "Ton mot de passe provisoire te sera donné séparément.",
      "Tu devras en choisir un nouveau à ta première connexion.",
    ].join("\n");

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(loginLink);
      toast.success("Lien copié");
    } catch {
      toast.error("Copie impossible : sélectionnez le lien et copiez-le à la main.");
    }
  };

  const openWhatsApp = () => {
    // Numéros congolais : 9 chiffres avec le 0 de tête, indicatif +242
    const target = /^\d{9}$/.test(loginId) ? `242${loginId}` : "";
    window.open(
      `https://wa.me/${target}?text=${encodeURIComponent(shareMessage())}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
        <KeyRound className="h-4 w-4 text-slate-500" aria-hidden="true" />
        <div>
          <h3 className="text-base font-semibold">Accès à l&apos;espace chauffeur</h3>
          <p className="text-xs text-slate-500">
            Le chauffeur se connecte avec son numéro de téléphone sur <span className="font-mono">/connexion</span>.
          </p>
        </div>
      </div>

      <div className="p-5 space-y-4">
        {loadError ? (
          <p role="alert" className="text-sm text-amber-700 dark:text-amber-400">{loadError}</p>
        ) : !info ? (
          <p className="text-sm text-slate-500">Chargement…</p>
        ) : !info.synced ? (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            Ce chauffeur n&apos;est pas encore enregistré sur le serveur. Attendez la fin de la synchronisation, puis rouvrez cette fiche.
          </p>
        ) : (
          <>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm">
              <span className="text-slate-500">Identifiant : </span>
              <span className="font-mono font-semibold">{account?.username ?? info.identifiant}</span>
              {account?.lastLoginAt && (
                <span className="block text-xs text-slate-500">
                  Dernière connexion : {new Date(account.lastLoginAt).toLocaleString("fr-FR")}
                </span>
              )}
              {account?.mustChangePassword && (
                <span className="block text-xs text-amber-700 dark:text-amber-400">
                  Mot de passe provisoire : le chauffeur doit en choisir un nouveau à sa première connexion.
                </span>
              )}
            </div>

            {account && (
              <div className="space-y-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 p-3">
                <div className="text-sm font-medium">Lien de connexion à envoyer au chauffeur</div>
                <Input readOnly value={loginLink} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => void copyLink()}>
                    <Copy className="h-4 w-4" />
                    <span>Copier le lien</span>
                  </Button>
                  <Button type="button" size="sm" onClick={openWhatsApp}>
                    <MessageCircle className="h-4 w-4" />
                    <span>Envoyer par WhatsApp</span>
                  </Button>
                </div>
                {lastPassword && (
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-emerald-600"
                      checked={includePassword}
                      onChange={(e) => setIncludePassword(e.target.checked)}
                    />
                    <span>Inclure le mot de passe provisoire dans le message</span>
                  </label>
                )}
                <p className="text-[11px] text-slate-500">
                  Le même lien sert à tous : chacun arrive sur son espace selon son compte. Une fois l&apos;appli installée,
                  elle s&apos;ouvre sur cette connexion, puis directement sur l&apos;espace du chauffeur.
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="acces-password">
                {account ? "Nouveau mot de passe (laisser vide pour ne pas changer)" : "Mot de passe provisoire"}
              </Label>
              <Input
                id="acces-password"
                type="text"
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="8 caractères minimum"
              />
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Ce que le chauffeur peut voir</legend>
              <p className="text-xs text-slate-500">
                Déclarer un versement et suivre ses déclarations est toujours permis.
              </p>
              {DRIVER_PERMISSIONS.map((p) => (
                <label key={p} className="flex min-h-[40px] items-center gap-3 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-emerald-600"
                    checked={permissions.includes(p)}
                    onChange={() => toggle(p)}
                  />
                  <span>{DRIVER_PERMISSION_LABELS[p]}</span>
                </label>
              ))}
            </fieldset>

            <label className="flex items-center justify-between gap-3 text-sm">
              <span>
                <span className="font-medium">Accès activé</span>
                <span className="block text-xs text-slate-500">Désactivé : le chauffeur ne peut plus se connecter.</span>
              </span>
              <Switch checked={active} onCheckedChange={setActive} aria-label="Accès activé" />
            </label>

            {errorMsg && (
              <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{errorMsg}</p>
            )}

            <Button
              type="button"
              disabled={saving || (!account && password.length < 8)}
              onClick={() => void save()}
            >
              {saving ? "Enregistrement..." : account ? "Enregistrer" : "Créer l'accès"}
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
