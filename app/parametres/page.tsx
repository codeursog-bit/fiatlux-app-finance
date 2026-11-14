"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  AlertTriangle,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  LogOut,
  Moon,
  RefreshCw,
  Server,
  Shield,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { useTheme } from "@/components/layout/ThemeProvider";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { PWAInstallButton } from "@/components/shared/PWAInstallButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  logoutAndLock,
  setSessionUnlockedFlag,
  setupOrUpdatePin,
} from "@/src/lib/auth-client";
import { db, setMeta } from "@/src/lib/db";
import { clearAllBusinessData, loadDemoData } from "@/src/lib/demo-data";
import {
  exportFullJsonBackup,
  exportMonthlyPdfReport,
  exportTableCsv,
  type FullBackupPayload,
  parseBackupFile,
  restoreFullBackup,
} from "@/src/lib/export";
import { formatDateFR, todayISO } from "@/src/lib/finance";
import {
  useAppSettings,
  usePendingOutboxCount,
  useDemoMode,
  useQuarantine,
} from "@/src/lib/hooks/useFleetData";
import {
  enqueueAllLocalRecordsForResync,
  syncNow,
  useSyncEngineStatus,
} from "@/src/lib/sync";
import type { AppSettings } from "@/src/lib/types";
import type { PeerSyncStatus } from "@/src/server/sync/peer-worker";

interface ServerInfoResponse extends PeerSyncStatus {
  lanIps: string[];
  currentOrigin: string | null;
}

export default function ParametresPage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const settings = useAppSettings();
  const pendingCount = usePendingOutboxCount();
  const quarantine = useQuarantine() ?? [];
  const demoMode = useDemoMode();
  const syncState = useSyncEngineStatus();

  const [draft, setDraft] = useState<{
    businessName?: string;
    currency?: string;
    weekStartsOn?: "1" | "0";
    autoLockMinutes?: string;
  }>({});

  const businessName = draft.businessName ?? settings.businessName;
  const currency = draft.currency ?? settings.currency;
  const weekStartsOn =
    draft.weekStartsOn ?? (String(settings.weekStartsOn) as "1" | "0");
  const autoLockMinutes =
    draft.autoLockMinutes ?? String(settings.autoLockMinutes);

  // PIN update
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  // PDF month
  const [pdfMonth, setPdfMonth] = useState(() => todayISO().slice(0, 7));

  // Restore preview
  const [pendingRestore, setPendingRestore] = useState<FullBackupPayload | null>(
    null
  );

  // Confirm modals
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [demoConfirmOpen, setDemoConfirmOpen] = useState(false);
  const [wipeConfirmOpen, setWipeConfirmOpen] = useState(false);
  const [resyncConfirmOpen, setResyncConfirmOpen] = useState(false);
  const [peerResendConfirmOpen, setPeerResendConfirmOpen] = useState(false);

  // Server & QR code
  const [serverInfo, setServerInfo] = useState<ServerInfoResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [syncingPeer, setSyncingPeer] = useState(false);

  useEffect(() => {
    let active = true;
    if (!navigator.onLine) return;

    fetch("/api/server/info", { credentials: "same-origin" })
      .then((res) => (res.ok ? (res.json() as Promise<ServerInfoResponse>) : null))
      .then(async (data) => {
        if (!active || !data) return;
        setServerInfo(data);
        const urlForQr =
          data.lanIps.length > 0
            ? `https://${data.lanIps[0]}`
            : data.currentOrigin || window.location.origin;
        const qr = await QRCode.toDataURL(urlForQr, {
          width: 180,
          margin: 1,
          color: { dark: "#0f172a", light: "#ffffff" },
        });
        if (active) setQrDataUrl(qr);
      })
      .catch(() => {
        // Silencieux hors ligne ou non connecté au serveur
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated: AppSettings = {
      businessName: businessName.trim() || "FIAT LUX services",
      currency: currency.trim() || "FCFA",
      weekStartsOn: weekStartsOn === "0" ? 0 : 1,
      autoLockMinutes: Number(autoLockMinutes) as AppSettings["autoLockMinutes"],
    };
    await setMeta("appSettings", updated);
    setDraft({});
    toast.success("Paramètres enregistrés");
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(newPin)) {
      toast.error("Le code PIN doit contenir entre 4 et 6 chiffres.");
      return;
    }
    if (newPin !== confirmPin) {
      toast.error("Les deux codes PIN ne correspondent pas.");
      return;
    }
    await setupOrUpdatePin(newPin);
    setNewPin("");
    setConfirmPin("");
    toast.success("Code PIN mis à jour");
  };

  const handleBackupFilePick = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackupFile(text);
      setPendingRestore(parsed);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Fichier de sauvegarde invalide."
      );
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    try {
      // Filet de sécurité : l'état actuel est téléchargé avant d'être remplacé
      await exportFullJsonBackup("avant-restauration");
      const result = await restoreFullBackup(pendingRestore);
      setPendingRestore(null);
      const extra =
        result.skipped.length > 0
          ? ` ${result.skipped.length} enregistrement(s) invalide(s) ignoré(s).`
          : "";
      toast.success(
        `Sauvegarde restaurée : ${result.imported} enregistrement(s).${extra}`
      );
      if (result.skipped.length > 0) {
        console.warn("[restauration] enregistrements ignorés :", result.skipped);
      }
      void syncNow();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "La restauration a échoué."
      );
    }
  };

  const handleLoadDemo = async () => {
    try {
      await loadDemoData();
      setDemoConfirmOpen(false);
      toast.success("Données de test chargées sur cet appareil uniquement");
    } catch (err) {
      setDemoConfirmOpen(false);
      toast.error(
        err instanceof Error ? err.message : "Impossible de charger les données de test."
      );
    }
  };

  const handleWipeAll = async () => {
    try {
      if (!demoMode) {
        // Filet de sécurité avant une suppression qui se propage partout
        await exportFullJsonBackup("avant-effacement");
      }
      const res = await clearAllBusinessData();
      setWipeConfirmOpen(false);
      toast.success(
        res.mode === "demo"
          ? "Données de test retirées"
          : `${res.count} enregistrement(s) effacé(s) sur tous les appareils`
      );
      if (res.mode === "real") void syncNow();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "L'effacement a échoué.");
    }
  };

  const handleClientResync = async () => {
    await enqueueAllLocalRecordsForResync();
    setResyncConfirmOpen(false);
    const res = await syncNow({ manual: true, acceptNewServerInstance: true });
    if (res.ok) {
      toast.success("Resynchronisation complète réussie.");
    } else {
      toast.error("Resynchronisation mise en file d'attente.");
    }
  };

  const handlePeerSync = async (forceFullPush = false) => {
    setSyncingPeer(true);
    try {
      const res = await fetch("/api/server/sync-peer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ forceFullPush }),
      });
      if (!res.ok) {
        toast.error("Impossible de synchroniser avec le serveur cloud.");
        return;
      }
      const data = (await res.json()) as {
        result: { ok: boolean; pushed: number; pulled: number; error?: string };
        status: ServerInfoResponse;
      };
      setServerInfo((prev) => (prev ? { ...prev, ...data.status } : prev));
      if (data.result.ok) {
        toast.success(
          `Synchro cloud réussie (${data.result.pushed} envoyée(s), ${data.result.pulled} reçue(s)).`
        );
      } else {
        toast.error(data.result.error || "Serveur cloud injoignable.");
      }
    } finally {
      setSyncingPeer(false);
      setPeerResendConfirmOpen(false);
    }
  };

  const handleLogout = async () => {
    await logoutAndLock();
    setLogoutConfirmOpen(false);
    router.replace("/connexion");
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* 1. Paramètres généraux & Apparence */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Général & Apparence</h2>
            <p className="text-xs text-slate-500">
              Personnalisez le nom de votre activité, la devise et le thème visuel.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={theme === "light" ? "default" : "outline"}
              size="sm"
              onClick={() => setTheme("light")}
            >
              <Sun className="h-4 w-4" />
              <span>Clair</span>
            </Button>
            <Button
              type="button"
              variant={theme === "dark" ? "default" : "outline"}
              size="sm"
              onClick={() => setTheme("dark")}
            >
              <Moon className="h-4 w-4" />
              <span>Sombre</span>
            </Button>
          </div>
        </div>

        <form onSubmit={handleSaveGeneral} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="set-name">Nom de l&apos;activité</Label>
            <Input
              id="set-name"
              value={businessName}
              onChange={(e) =>
                setDraft((d) => ({ ...d, businessName: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="set-currency">Devise</Label>
            <Input
              id="set-currency"
              value={currency}
              onChange={(e) =>
                setDraft((d) => ({ ...d, currency: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="set-week">Début de semaine</Label>
            <Select
              value={weekStartsOn}
              onValueChange={(v) =>
                setDraft((d) => ({ ...d, weekStartsOn: v as "1" | "0" }))
              }
            >
              <SelectTrigger id="set-week">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Lundi</SelectItem>
                <SelectItem value="0">Dimanche</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
            <PWAInstallButton />
            <Button type="submit">Enregistrer les réglages</Button>
          </div>
        </form>
      </section>

      {/* 2. Sécurité & Code PIN */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <Shield className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          <div>
            <h2 className="text-base font-semibold">Sécurité & Verrouillage</h2>
            <p className="text-xs text-slate-500">
              Code PIN stocké localement par dérivation cryptographique PBKDF2.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleChangePin}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
        >
          <div className="space-y-1.5">
            <Label htmlFor="pin-new">Nouveau PIN (4-6 chiffres)</Label>
            <Input
              id="pin-new"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
              placeholder="••••"
              className="font-mono tracking-widest"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pin-confirm">Confirmer le PIN</Label>
            <Input
              id="pin-confirm"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ""))}
              placeholder="••••"
              className="font-mono tracking-widest"
            />
          </div>
          <Button type="submit" variant="outline">
            Changer le code PIN
          </Button>
        </form>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <Label htmlFor="auto-lock-select" className="whitespace-nowrap">
              Verrouillage automatique
            </Label>
            <Select
              value={autoLockMinutes}
              onValueChange={async (v) => {
                setDraft((d) => ({ ...d, autoLockMinutes: v }));
                await setMeta("appSettings", {
                  ...settings,
                  autoLockMinutes: Number(v) as AppSettings["autoLockMinutes"],
                });
                toast.success("Délai de verrouillage mis à jour");
              }}
            >
              <SelectTrigger id="auto-lock-select" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 minute</SelectItem>
                <SelectItem value="5">5 minutes</SelectItem>
                <SelectItem value="15">15 minutes</SelectItem>
                <SelectItem value="0">Jamais</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSessionUnlockedFlag(false)}
            >
              <Lock className="h-4 w-4" />
              <span>Verrouiller maintenant</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setLogoutConfirmOpen(true)}
            >
              <LogOut className="h-4 w-4" />
              <span>Se déconnecter</span>
            </Button>
          </div>
        </div>
      </section>

      {/* 3. Synchronisation appareil -> serveur */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Synchronisation appareil</h2>
            <p className="text-xs text-slate-500">
              État : <strong className="text-slate-700 dark:text-slate-200">{syncState.state}</strong> ·{" "}
              <span className="font-mono">{pendingCount}</span> modification(s) en attente
              {syncState.lastSyncAt
                ? ` · Dernière synchro : ${formatDateFR(syncState.lastSyncAt)}`
                : ""}
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              const r = await syncNow({ manual: true });
              if (r.ok) {
                toast.success(
                  `Synchro OK (${r.pushed} envoyée(s), ${r.pulled} reçue(s)).`
                );
              } else if (syncState.lastError) {
                toast.error(syncState.lastError);
              }
            }}
          >
            <RefreshCw className="h-4 w-4" />
            <span>Synchroniser maintenant</span>
          </Button>
        </div>

        {demoMode && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-900 dark:text-amber-300">
            Mode démonstration : ces données restent sur cet appareil et la synchronisation est suspendue.
            Utilisez « Tout effacer » pour revenir à vos vraies données.
          </div>
        )}

        {quarantine.length > 0 && (
          <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-red-900 dark:text-red-300">
              <AlertTriangle className="h-4 w-4" />
              <span>
                {quarantine.length} enregistrement(s) refusé(s) par le serveur
              </span>
            </div>
            <p className="text-xs text-red-800 dark:text-red-300/90">
              Ils ne bloquent pas la synchronisation du reste. Corrigez-les en les modifiant dans l&apos;application,
              ou réessayez l&apos;envoi.
            </p>
            <ul className="space-y-1 text-xs text-red-900 dark:text-red-200">
              {quarantine.slice(0, 5).map((q) => (
                <li key={q.id}>
                  <span className="font-mono">{q.table}</span> · {q.error}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  const entries = await db.quarantine.toArray();
                  await db.transaction("rw", db.outbox, db.quarantine, async () => {
                    for (const q of entries) {
                      await db.outbox.where("recordId").equals(q.recordId).delete();
                      await db.outbox.add({
                        table: q.table,
                        recordId: q.recordId,
                        operation: "update",
                        payload: q.payload,
                        tentative: 0,
                        lastError: null,
                        createdAt: new Date().toISOString(),
                      });
                    }
                    await db.quarantine.clear();
                  });
                  void syncNow({ manual: true });
                }}
              >
                Réessayer l&apos;envoi
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={async () => {
                  await db.quarantine.clear();
                  toast.success("Liste effacée");
                }}
              >
                Ignorer
              </Button>
            </div>
          </div>
        )}

        {syncState.instanceMismatch && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4" />
              <span>Réinitialisation du serveur détectée</span>
            </div>
            <p className="text-xs text-amber-800 dark:text-amber-200">
              L&apos;identifiant de la base serveur a changé. Confirmez pour renvoyer toutes vos données locales vers ce serveur sans perte.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => setResyncConfirmOpen(true)}
            >
              Renvoyer toutes mes données locales
            </Button>
          </div>
        )}
      </section>

      {/* 4. Serveur & Nœud local (QR code + synchro PC <-> Cloud) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Server className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          <div>
            <h2 className="text-base font-semibold">
              Serveur & Synchronisation Cloud
            </h2>
            <p className="text-xs text-slate-500">
              Accès réseau local pour téléphone/tablette et liaison pair à pair.
            </p>
          </div>
        </div>

        {serverInfo ? (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-8 space-y-2 text-sm">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3">
                  <div className="text-slate-500">Rôle du nœud</div>
                  <div className="mt-0.5 font-mono font-semibold uppercase">
                    {serverInfo.role} ({serverInfo.nodeId})
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3">
                  <div className="text-slate-500">Lien avec le cloud</div>
                  <div className="mt-0.5 font-semibold">
                    {serverInfo.status === "connected"
                      ? "Connecté"
                      : serverInfo.status === "unreachable"
                      ? "Injoignable"
                      : serverInfo.status === "instance_mismatch"
                      ? "Cloud réinitialisé"
                      : serverInfo.status === "cloud_node"
                      ? "Nœud Cloud principal"
                      : "Jamais synchronisé"}
                  </div>
                </div>
              </div>

              {serverInfo.role === "local" && (
                <>
                  <p className="text-xs text-slate-500">
                    Changements locaux en attente vers le cloud :{" "}
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {serverInfo.pendingLocalChanges}
                    </span>
                    {serverInfo.lastSyncAt
                      ? ` · Dernière synchro : ${new Date(
                          serverInfo.lastSyncAt
                        ).toLocaleString("fr-FR")}`
                      : ""}
                  </p>
                  {serverInfo.lastError && (
                    <p className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                      {serverInfo.lastError}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      disabled={syncingPeer || !serverInfo.configured}
                      onClick={() => void handlePeerSync(false)}
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${syncingPeer ? "animate-spin" : ""}`}
                      />
                      <span>Synchroniser avec le cloud</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={syncingPeer || !serverInfo.configured}
                      onClick={() => setPeerResendConfirmOpen(true)}
                    >
                      Renvoyer toutes les données
                    </Button>
                  </div>
                </>
              )}
            </div>

            {qrDataUrl && (
              <div className="md:col-span-4 flex flex-col items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt="QR code d'accès local FIAT LUX services"
                  referrerPolicy="no-referrer"
                  className="h-36 w-36 rounded-lg bg-white p-1"
                />
                <span className="mt-2 font-mono text-[11px] text-slate-600 dark:text-slate-300 break-all">
                  {serverInfo.lanIps[0]
                    ? `https://${serverInfo.lanIps[0]}`
                    : serverInfo.currentOrigin}
                </span>
                <span className="text-[11px] text-slate-500">
                  Scanner depuis un téléphone sur le même Wi-Fi
                </span>
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Connectez-vous à un serveur PostgreSQL (PC local ou Cloud) pour afficher l&apos;état du nœud et le QR code réseau.
          </p>
        )}
      </section>

      {/* 5. Exports CSV / PDF & Sauvegarde JSON */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <Database className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          <div>
            <h2 className="text-base font-semibold">Exports & Sauvegarde</h2>
            <p className="text-xs text-slate-500">
              Tous les exports (CSV, PDF, JSON) sont générés localement et fonctionnent hors ligne.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Exports Excel / CSV (UTF-8 avec BOM)
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["motos", "Motos"],
                ["chauffeurs", "Chauffeurs"],
                ["recettes", "Recettes"],
                ["depenses", "Dépenses"],
                ["pannes", "Pannes"],
              ] as const
            ).map(([key, label]) => (
              <Button
                key={key}
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await exportTableCsv(key);
                  toast.success(`Export CSV ${label} téléchargé`);
                }}
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>{label}</span>
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="space-y-1.5">
            <Label htmlFor="pdf-month">Rapport financier mensuel (PDF)</Label>
            <Input
              id="pdf-month"
              type="month"
              value={pdfMonth}
              onChange={(e) => setPdfMonth(e.target.value)}
              className="w-48 font-mono"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              await exportMonthlyPdfReport(pdfMonth);
              toast.success("Rapport PDF généré");
            }}
          >
            <FileText className="h-4 w-4" />
            <span>Télécharger le rapport PDF</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              await exportFullJsonBackup();
              toast.success("Sauvegarde JSON complète téléchargée");
            }}
          >
            <Download className="h-4 w-4" />
            <span>Sauvegarder toute la base (JSON)</span>
          </Button>

          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors">
            <Upload className="h-4 w-4" />
            <span>Restaurer depuis un fichier JSON</span>
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={handleBackupFilePick}
            />
          </label>
        </div>
      </section>

      {/* 6. Données de test & Zone sensible */}
      <section className="rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-red-600 dark:text-red-400">
            Données de test & Zone sensible
          </h2>
          <p className="text-xs text-slate-500">
            Chargez un jeu de données réaliste pour tester les tableaux ou effacez complètement la base locale.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => setDemoConfirmOpen(true)}
          >
            Charger des données de test
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => setWipeConfirmOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            <span>Tout effacer</span>
          </Button>
        </div>
      </section>

      <div className="text-xs text-slate-500 pb-4">
        À propos · FIAT LUX services — Gestion de flotte de motos hors ligne et synchronisée.
      </div>

      {/* Dialogues de confirmation */}
      <ConfirmDialog
        open={logoutConfirmOpen}
        onOpenChange={setLogoutConfirmOpen}
        title="Se déconnecter ?"
        description={
          pendingCount > 0
            ? `Attention : il reste ${pendingCount} modification(s) locale(s) non synchronisée(s). Elles seront conservées sur cet appareil pour votre prochaine connexion.`
            : "L'application sera verrouillée et votre session serveur sera fermée."
        }
        confirmLabel="Se déconnecter"
        destructive={false}
        onConfirm={handleLogout}
      />

      <ConfirmDialog
        open={demoConfirmOpen}
        onOpenChange={setDemoConfirmOpen}
        title="Charger les données de démonstration ?"
        description="5 motos, 4 chauffeurs et 40 jours d'historique fictif sont chargés sur cet appareil uniquement. Rien n'est envoyé au serveur. Refusé si l'application contient déjà de vraies données."
        confirmLabel="Charger les données de test"
        destructive={false}
        onConfirm={handleLoadDemo}
      />

      <ConfirmDialog
        open={wipeConfirmOpen}
        onOpenChange={setWipeConfirmOpen}
        title="Tout effacer ?"
        description={
          demoMode
            ? "Les données de démonstration seront retirées de cet appareil."
            : "Toutes les motos, chauffeurs, recettes, dépenses et pannes seront supprimées sur cet appareil ET sur tous vos autres appareils et serveurs après synchronisation. Une sauvegarde JSON est téléchargée automatiquement avant."
        }
        confirmLabel="Tout effacer"
        requireKeyword="SUPPRIMER"
        onConfirm={handleWipeAll}
      />

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        onOpenChange={(open) => !open && setPendingRestore(null)}
        title="Restaurer cette sauvegarde JSON ?"
        description={
          pendingRestore
            ? `Contenu détecté (export du ${formatDateFR(
                pendingRestore.exportedAt
              )}) : ${pendingRestore.motos.length} motos, ${
                pendingRestore.chauffeurs.length
              } chauffeurs, ${pendingRestore.recettes.length} recettes, ${
                pendingRestore.depenses.length
              } dépenses et ${
                pendingRestore.pannes.length
              } pannes. L'état actuel sera téléchargé en sauvegarde, puis remplacé par ce fichier sur tous vos appareils.`
            : ""
        }
        confirmLabel="Restaurer"
        destructive={true}
        onConfirm={handleConfirmRestore}
      />

      <ConfirmDialog
        open={resyncConfirmOpen}
        onOpenChange={setResyncConfirmOpen}
        title="Renvoyer toutes les données locales ?"
        description="Toutes vos données locales seront ré-envoyées vers le serveur pour rétablir la synchronisation."
        confirmLabel="Confirmer le renvoi"
        destructive={false}
        onConfirm={handleClientResync}
      />

      <ConfirmDialog
        open={peerResendConfirmOpen}
        onOpenChange={setPeerResendConfirmOpen}
        title="Renvoyer toute la base locale vers le cloud ?"
        description="Tous les enregistrements locaux du PC seront envoyés par lots vers le serveur cloud (sans dupliquer les lignes existantes)."
        confirmLabel="Renvoyer vers le cloud"
        destructive={false}
        onConfirm={() => handlePeerSync(true)}
      />
    </div>
  );
}
