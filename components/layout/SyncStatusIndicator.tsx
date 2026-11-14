"use client";

import {
  AlertCircle,
  CheckCircle2,
  HardDrive,
  KeyRound,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { usePendingOutboxCount, useQuarantine } from "@/src/lib/hooks/useFleetData";
import { useOnlineStatus } from "@/src/lib/hooks/useOnlineStatus";
import { syncNow, useSyncEngineStatus } from "@/src/lib/sync";

export function SyncStatusIndicator({
  compact = false,
}: {
  compact?: boolean;
}) {
  const isOnline = useOnlineStatus();
  const syncState = useSyncEngineStatus();
  const pendingCount = usePendingOutboxCount();
  const refusedCount = (useQuarantine() ?? []).length;

  const effectiveState = !isOnline ? "offline" : syncState.state;

  let label = "À jour";
  let Icon = CheckCircle2;
  let tone = "text-emerald-600 dark:text-emerald-400";

  if (effectiveState === "offline") {
    label = "Hors ligne";
    Icon = WifiOff;
    tone = "text-amber-600 dark:text-amber-400";
  } else if (effectiveState === "syncing") {
    label = "Synchronisation...";
    Icon = RefreshCw;
    tone = "text-emerald-600 dark:text-emerald-400";
  } else if (effectiveState === "error") {
    label = "Erreur de synchro";
    Icon = AlertCircle;
    tone = "text-red-600 dark:text-red-400";
  } else if (effectiveState === "paused_auth") {
    label = "Reconnexion requise";
    Icon = KeyRound;
    tone = "text-amber-600 dark:text-amber-400";
  } else if (effectiveState === "local_only") {
    label = "Mode local";
    Icon = HardDrive;
    tone = "text-slate-500 dark:text-slate-400";
  }

  const handleManualSync = async () => {
    if (!isOnline) {
      toast.info("Appareil hors ligne. Les modifications restent enregistrées en local.");
      return;
    }
    const res = await syncNow({ manual: true });
    if (res.ok) {
      if (res.pushed > 0 || res.pulled > 0) {
        toast.success(
          `Synchronisation terminée (${res.pushed} envoyée(s), ${res.pulled} reçue(s)).`
        );
      } else {
        toast.success("Données déjà à jour.");
      }
    } else if (syncState.lastError) {
      toast.error(syncState.lastError);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleManualSync()}
      title={syncState.lastError ?? "Cliquer pour synchroniser maintenant"}
      className={cn(
        "inline-flex items-center gap-2 rounded-lg text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 cursor-pointer",
        compact ? "min-h-[40px] px-2.5 py-1.5" : "w-full min-h-[44px] px-3 py-2"
      )}
    >
      <Icon
        className={cn(
          "h-4 w-4 shrink-0",
          tone,
          effectiveState === "syncing" && "animate-spin"
        )}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
          <span className="truncate">{label}</span>
          {pendingCount > 0 && (
            <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400 shrink-0">
              · {pendingCount} en attente
            </span>
          )}
          {refusedCount > 0 && (
            <span className="font-mono text-[11px] text-red-600 dark:text-red-400 shrink-0">
              · {refusedCount} refusé{refusedCount > 1 ? "s" : ""}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
