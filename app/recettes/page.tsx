"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Banknote,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { QuickRecetteModal } from "@/components/recettes/QuickRecetteModal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  addDaysISO,
  formatDateFR,
  formatFCFA,
  todayISO,
} from "@/src/lib/finance";
import {
  EMPTY_LIST,
  useAppSettings,
  useChauffeurs,
  useMotos,
  useRecettes,
} from "@/src/lib/hooks/useFleetData";
import { recettesRepo } from "@/src/lib/repositories";
import { syncNow } from "@/src/lib/sync";
import type { Recette } from "@/src/lib/types";

type RecetteViewMode = "day" | "week" | "month";

export default function RecettesPage() {
  const settings = useAppSettings();
  const recettes = useRecettes();
  const motos = useMotos() ?? EMPTY_LIST;
  const chauffeurs = useChauffeurs() ?? EMPTY_LIST;

  const [viewMode, setViewMode] = useState<RecetteViewMode>("day");
  const [selectedDate, setSelectedDate] = useState(() => todayISO());
  const [motoFilter, setMotoFilter] = useState("all");
  const [chauffeurFilter, setChauffeurFilter] = useState("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecette, setEditingRecette] = useState<Recette | null>(null);
  const [defaultMotoId, setDefaultMotoId] = useState<string | undefined>(
    undefined
  );
  const [deleteTarget, setDeleteTarget] = useState<Recette | null>(null);

  const motoById = useMemo(
    () => new Map(motos.map((m) => [m.id, m])),
    [motos]
  );
  const chauffeurById = useMemo(
    () => new Map(chauffeurs.map((c) => [c.id, c])),
    [chauffeurs]
  );

  const dateBounds = useMemo(() => {
    if (viewMode === "day") {
      return { start: selectedDate, end: selectedDate };
    }
    if (viewMode === "week") {
      const [y, m, d] = selectedDate.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      const dayOfWeek = dt.getUTCDay(); // 0=Sun
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const start = addDaysISO(selectedDate, diffToMonday);
      const end = addDaysISO(start, 6);
      return { start, end };
    }
    const prefix = selectedDate.slice(0, 7);
    return { start: `${prefix}-01`, end: `${prefix}-31` };
  }, [viewMode, selectedDate]);

  const filteredRecettes = useMemo(() => {
    if (!recettes) return [];
    return recettes.filter((r) => {
      if (r.date < dateBounds.start || r.date > dateBounds.end) return false;
      if (motoFilter !== "all" && r.motoId !== motoFilter) return false;
      if (chauffeurFilter !== "all" && r.chauffeurId !== chauffeurFilter)
        return false;
      return true;
    });
  }, [recettes, dateBounds, motoFilter, chauffeurFilter]);

  const totals = useMemo(() => {
    const verse = filteredRecettes.reduce((s, r) => s + r.montantVerse, 0);
    const attendu = filteredRecettes.reduce((s, r) => s + r.montantAttendu, 0);
    return { verse, attendu, ecart: verse - attendu };
  }, [filteredRecettes]);

  const missingTodayMotos = useMemo(() => {
    if (!recettes || viewMode !== "day") return [];
    const paidMotoIds = new Set(
      recettes.filter((r) => r.date === selectedDate).map((r) => r.motoId)
    );
    return motos.filter(
      (m) => m.statut === "en_service" && !paidMotoIds.has(m.id)
    );
  }, [recettes, motos, viewMode, selectedDate]);

  if (recettes === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  const currency = settings.currency;

  const stepDate = (direction: -1 | 1) => {
    if (viewMode === "day") {
      setSelectedDate((d) => addDaysISO(d, direction));
    } else if (viewMode === "week") {
      setSelectedDate((d) => addDaysISO(d, direction * 7));
    } else {
      const [y, m] = selectedDate.slice(0, 7).split("-").map(Number);
      const next = new Date(Date.UTC(y, m - 1 + direction, 1));
      setSelectedDate(next.toISOString().slice(0, 10));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await recettesRepo.softDelete(deleteTarget.id);
    toast.success("Recette supprimée");
    setDeleteTarget(null);
    void syncNow();
  };

  return (
    <div className="space-y-5">
      {/* Contrôles de vue et navigation de dates */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
            {(
              [
                { id: "day", label: "Jour" },
                { id: "week", label: "Semaine" },
                { id: "month", label: "Mois" },
              ] as const
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setViewMode(v.id)}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === v.id
                    ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => stepDate(-1)}
              aria-label="Période précédente"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-auto font-mono text-xs"
              aria-label="Date sélectionnée"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => stepDate(1)}
              aria-label="Période suivante"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            {selectedDate !== todayISO() && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedDate(todayISO())}
              >
                Aujourd&apos;hui
              </Button>
            )}
          </div>
        </div>

        <Button
          type="button"
          onClick={() => {
            setEditingRecette(null);
            setDefaultMotoId(undefined);
            setModalOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          <span>Ajouter une recette</span>
        </Button>
      </div>

      {/* Récapitulatif */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">Total versé</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-slate-50">
            {formatFCFA(totals.verse, currency)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">Total attendu</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-slate-50">
            {formatFCFA(totals.attendu, currency)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">Écart net</div>
          <div
            className={`mt-1 font-mono text-xl font-bold ${
              totals.ecart < 0
                ? "text-red-600 dark:text-red-400"
                : totals.ecart > 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-slate-700 dark:text-slate-200"
            }`}
          >
            {totals.ecart > 0 ? "+" : ""}
            {formatFCFA(totals.ecart, currency)}
          </div>
        </div>
      </section>

      {/* Motos sans versement ce jour */}
      {missingTodayMotos.length > 0 && (
        <section className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              Motos en service sans versement le {formatDateFR(selectedDate)} ({missingTodayMotos.length})
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {missingTodayMotos.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setEditingRecette(null);
                  setDefaultMotoId(m.id);
                  setModalOpen(true);
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 hover:border-emerald-500 transition-colors cursor-pointer"
              >
                <span className="font-mono font-semibold">{m.plaque}</span>
                <span className="text-slate-500">Saisir</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Filtres */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
        <Select value={motoFilter} onValueChange={setMotoFilter}>
          <SelectTrigger aria-label="Filtrer par moto">
            <SelectValue placeholder="Toutes les motos" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les motos</SelectItem>
            {motos.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.plaque} · {m.marque}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={chauffeurFilter} onValueChange={setChauffeurFilter}>
          <SelectTrigger aria-label="Filtrer par chauffeur">
            <SelectValue placeholder="Tous les chauffeurs" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les chauffeurs</SelectItem>
            {chauffeurs.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.nom}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Liste des recettes */}
      {filteredRecettes.length === 0 ? (
        <EmptyState
          icon={Banknote}
          title="Aucun versement pour cette période"
          description={`Aucune recette enregistrée entre le ${formatDateFR(
            dateBounds.start
          )} et le ${formatDateFR(dateBounds.end)}.`}
          actionLabel="Saisir une recette"
          onAction={() => {
            setEditingRecette(null);
            setDefaultMotoId(undefined);
            setModalOpen(true);
          }}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {filteredRecettes.map((r) => {
            const moto = motoById.get(r.motoId);
            const driver = chauffeurById.get(r.chauffeurId);
            const ecart = r.montantVerse - r.montantAttendu;

            return (
              <div
                key={r.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {moto?.plaque ?? "Moto"}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {driver?.nom ?? "Chauffeur"}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-xs text-slate-500">
                      {formatDateFR(r.date)}
                    </span>
                  </div>
                  {r.note && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {r.note}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="text-left sm:text-right font-mono">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-50">
                      {formatFCFA(r.montantVerse, currency)}
                    </div>
                    <div
                      className={`text-xs ${
                        ecart < 0
                          ? "text-red-600 dark:text-red-400"
                          : ecart > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-slate-400"
                      }`}
                    >
                      {ecart === 0
                        ? "Conforme"
                        : `${ecart > 0 ? "+" : ""}${formatFCFA(
                            ecart,
                            currency
                          )}`}
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Modifier la recette"
                      onClick={() => {
                        setEditingRecette(r);
                        setModalOpen(true);
                      }}
                    >
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Supprimer la recette"
                      onClick={() => setDeleteTarget(r)}
                      className="text-red-600 hover:text-red-700 dark:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <QuickRecetteModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editingRecette={editingRecette}
        defaultMotoId={defaultMotoId}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Supprimer cette recette ?"
        description={
          deleteTarget
            ? `Confirmez la suppression du versement de ${formatFCFA(
                deleteTarget.montantVerse,
                currency
              )} du ${formatDateFR(deleteTarget.date)}.`
            : ""
        }
        confirmLabel="Supprimer"
        onConfirm={handleDelete}
      />
    </div>
  );
}
