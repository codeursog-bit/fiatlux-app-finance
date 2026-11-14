"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Plus,
  Trash2,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { PanneFormSheet } from "@/components/pannes/PanneFormSheet";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  computePanneImmobilisation,
  formatDateFR,
  formatFCFA,
  getExpectedDailyForMoto,
} from "@/src/lib/finance";
import {
  EMPTY_LIST,
  useAffectations,
  useAppSettings,
  useChauffeurs,
  useMotos,
  usePannes,
  useRecettes,
} from "@/src/lib/hooks/useFleetData";
import { pannesRepo } from "@/src/lib/repositories";
import { syncNow } from "@/src/lib/sync";
import type { Panne } from "@/src/lib/types";

export default function PannesPage() {
  const settings = useAppSettings();
  const pannes = usePannes();
  const motos = useMotos() ?? EMPTY_LIST;
  const chauffeurs = useChauffeurs() ?? EMPTY_LIST;
  const affectations = useAffectations() ?? EMPTY_LIST;
  const recettes = useRecettes() ?? EMPTY_LIST;

  const [statutFilter, setStatutFilter] = useState<
    "toutes" | "actives" | "resolue"
  >("toutes");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Panne | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Panne | null>(null);

  const motoById = useMemo(
    () => new Map(motos.map((m) => [m.id, m])),
    [motos]
  );

  const enriched = useMemo(() => {
    if (!pannes) return [];
    return pannes
      .filter((p) => {
        if (statutFilter === "actives") return p.statut !== "resolue";
        if (statutFilter === "resolue") return p.statut === "resolue";
        return true;
      })
      .map((panne) => {
        const daily = getExpectedDailyForMoto(
          panne.motoId,
          affectations,
          chauffeurs,
          recettes
        );
        const immob = computePanneImmobilisation(panne, daily);
        return {
          panne,
          moto: motoById.get(panne.motoId),
          ...immob,
          critique: panne.statut !== "resolue" && immob.jours > 7,
        };
      });
  }, [pannes, statutFilter, affectations, chauffeurs, recettes, motoById]);

  const activeImmobilized = useMemo(() => {
    if (!pannes) return [];
    return pannes
      .filter((p) => p.statut !== "resolue")
      .map((panne) => {
        const daily = getExpectedDailyForMoto(
          panne.motoId,
          affectations,
          chauffeurs,
          recettes
        );
        const immob = computePanneImmobilisation(panne, daily);
        return {
          panne,
          moto: motoById.get(panne.motoId),
          ...immob,
          critique: immob.jours > 7,
        };
      });
  }, [pannes, affectations, chauffeurs, recettes, motoById]);

  const cumulativeCostByMoto = useMemo(() => {
    if (!pannes) return [];
    const map = new Map<string, { totalCost: number; count: number }>();
    for (const p of pannes) {
      const prev = map.get(p.motoId) ?? { totalCost: 0, count: 0 };
      prev.totalCost += p.coutReel ?? p.coutEstime;
      prev.count += 1;
      map.set(p.motoId, prev);
    }
    return Array.from(map.entries())
      .map(([motoId, info]) => ({
        moto: motoById.get(motoId),
        motoId,
        ...info,
      }))
      .sort((a, b) => b.totalCost - a.totalCost);
  }, [pannes, motoById]);

  if (pannes === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  const currency = settings.currency;

  const advanceStatus = async (panne: Panne) => {
    if (panne.statut === "ouverte") {
      await pannesRepo.update(panne.id, { statut: "en_reparation" });
      toast.success("Panne passée en réparation");
      void syncNow();
    } else {
      setEditing(panne);
      setSheetOpen(true);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await pannesRepo.softDelete(deleteTarget.id);
    toast.success("Panne supprimée");
    setDeleteTarget(null);
    void syncNow();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 self-start">
          {(
            [
              { id: "toutes", label: "Toutes" },
              { id: "actives", label: "En cours" },
              { id: "resolue", label: "Résolues" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatutFilter(f.id)}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                statutFilter === f.id
                  ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <Button
          type="button"
          onClick={() => {
            setEditing(null);
            setSheetOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          <span>Déclarer une panne</span>
        </Button>
      </div>

      {/* Vue d'ensemble : Motos actuellement à l'arrêt + Coût cumulé par moto */}
      {pannes.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-base font-semibold mb-3">
              Motos actuellement immobilisées ({activeImmobilized.length})
            </h2>
            {activeImmobilized.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                Aucune moto immobilisée en ce moment.
              </p>
            ) : (
              <div className="space-y-2.5">
                {activeImmobilized.map((item) => (
                  <div
                    key={item.panne.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border p-3 ${
                      item.critique
                        ? "border-red-300 dark:border-red-900/70 bg-red-50/60 dark:bg-red-950/20"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        {item.critique && (
                          <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
                        )}
                        <Link
                          href={`/motos/fiche?id=${item.panne.motoId}`}
                          className="font-mono text-sm font-bold hover:underline"
                        >
                          {item.moto?.plaque ?? "Moto"}
                        </Link>
                        <StatusBadge status={item.panne.statut} />
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {item.panne.description}
                      </p>
                    </div>
                    <div className="text-left sm:text-right font-mono text-xs shrink-0">
                      <div
                        className={`font-semibold ${
                          item.critique
                            ? "text-red-600 dark:text-red-400"
                            : "text-slate-900 dark:text-slate-100"
                        }`}
                      >
                        {item.jours} jour{item.jours > 1 ? "s" : ""} d&apos;arrêt
                        {item.critique ? " (> 7 j)" : ""}
                      </div>
                      <div className="text-slate-500">
                        Manque estimé : {formatFCFA(item.manqueAGagner, currency)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-base font-semibold mb-3">
              Coût cumulé des pannes par moto
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {cumulativeCostByMoto.map((row) => (
                <div
                  key={row.motoId}
                  className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0 text-sm"
                >
                  <div>
                    <span className="font-mono font-semibold">
                      {row.moto?.plaque ?? "Moto"}
                    </span>
                    <span className="ml-2 text-xs text-slate-500">
                      ({row.count} panne{row.count > 1 ? "s" : ""})
                    </span>
                  </div>
                  <span className="font-mono text-xs font-semibold">
                    {formatFCFA(row.totalCost, currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Liste des pannes */}
      {enriched.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="Aucune panne enregistrée"
          description="Déclarez une panne pour suivre les jours d'immobilisation, le manque à gagner et lier automatiquement la facture de réparation."
          actionLabel="Déclarer une panne"
          onAction={() => {
            setEditing(null);
            setSheetOpen(true);
          }}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {enriched.map(({ panne, moto, jours, manqueAGagner, critique }) => (
            <div
              key={panne.id}
              className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-4 py-4"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/motos/fiche?id=${panne.motoId}`}
                    className="font-mono text-sm font-bold hover:text-emerald-600 dark:hover:text-emerald-400"
                  >
                    {moto?.plaque ?? "Moto"}
                  </Link>
                  <StatusBadge status={panne.statut} />
                  {critique && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Immobilisée {jours} j
                    </span>
                  )}
                </div>

                <p className="text-sm text-slate-800 dark:text-slate-200">
                  {panne.description}
                </p>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <span>
                    Début : {formatDateFR(panne.dateDebut)}
                    {panne.dateFin ? ` · Fin : ${formatDateFR(panne.dateFin)}` : ""}
                  </span>
                  <span>·</span>
                  <span>
                    Immobilisation :{" "}
                    <strong className="font-mono text-slate-700 dark:text-slate-200">
                      {jours} j
                    </strong>
                  </span>
                  <span>·</span>
                  <span>
                    Manque à gagner :{" "}
                    <strong className="font-mono text-slate-700 dark:text-slate-200">
                      {formatFCFA(manqueAGagner, currency)}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 shrink-0">
                <div className="text-left lg:text-right font-mono text-xs">
                  <div className="text-slate-500">
                    Estimé : {formatFCFA(panne.coutEstime, currency)}
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Réel :{" "}
                    {panne.coutReel != null
                      ? formatFCFA(panne.coutReel, currency)
                      : "Non saisi"}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {panne.statut !== "resolue" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void advanceStatus(panne)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>
                        {panne.statut === "ouverte"
                          ? "Passer en réparation"
                          : "Résoudre"}
                      </span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Modifier la panne"
                    onClick={() => {
                      setEditing(panne);
                      setSheetOpen(true);
                    }}
                  >
                    <Edit3 className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Supprimer la panne"
                    onClick={() => setDeleteTarget(panne)}
                    className="text-red-600 hover:text-red-700 dark:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <PanneFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        editingPanne={editing}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Supprimer cette panne ?"
        description="La panne sera supprimée, ainsi que la dépense de réparation qui lui est liée."
        confirmLabel="Supprimer"
        onConfirm={handleDelete}
      />
    </div>
  );
}
