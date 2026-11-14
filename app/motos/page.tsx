"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bike, ChevronRight, Plus, Search } from "lucide-react";
import { MotoFormSheet } from "@/components/motos/MotoFormSheet";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { computeMotoStats, formatFCFA } from "@/src/lib/finance";
import {
  EMPTY_LIST,
  useAffectations,
  useAppSettings,
  useChauffeurs,
  useDepenses,
  useMotos,
  usePannes,
  useRecettes,
} from "@/src/lib/hooks/useFleetData";
import { MOTO_STATUT_LABELS, type Moto, type MotoStatut } from "@/src/lib/types";

const FILTER_OPTIONS: Array<{ id: "toutes" | MotoStatut; label: string }> = [
  { id: "toutes", label: "Toutes" },
  { id: "en_service", label: MOTO_STATUT_LABELS.en_service },
  { id: "en_panne", label: MOTO_STATUT_LABELS.en_panne },
  { id: "en_maintenance", label: MOTO_STATUT_LABELS.en_maintenance },
  { id: "vendue", label: MOTO_STATUT_LABELS.vendue },
];

export default function MotosPage() {
  const router = useRouter();
  const settings = useAppSettings();
  const motos = useMotos();
  const chauffeurs = useChauffeurs() ?? EMPTY_LIST;
  const affectations = useAffectations() ?? EMPTY_LIST;
  const recettes = useRecettes() ?? EMPTY_LIST;
  const depenses = useDepenses() ?? EMPTY_LIST;
  const pannes = usePannes() ?? EMPTY_LIST;

  const [search, setSearch] = useState("");
  const [statutFilter, setStatutFilter] = useState<"toutes" | MotoStatut>("toutes");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingMoto, setEditingMoto] = useState<Moto | null>(null);

  const enrichedMotos = useMemo(() => {
    if (!motos) return [];
    const q = search.trim().toLowerCase();
    return motos
      .filter((m) => {
        if (statutFilter !== "toutes" && m.statut !== statutFilter) return false;
        if (!q) return true;
        return (
          m.plaque.toLowerCase().includes(q) ||
          m.marque.toLowerCase().includes(q) ||
          m.modele.toLowerCase().includes(q)
        );
      })
      .map((moto) => ({
        moto,
        stats: computeMotoStats(
          moto,
          recettes,
          depenses,
          pannes,
          affectations,
          chauffeurs
        ),
      }));
  }, [motos, search, statutFilter, recettes, depenses, pannes, affectations, chauffeurs]);

  if (motos === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Barre d'outils */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par plaque, marque ou modèle..."
            className="pl-10"
          />
        </div>

        <Button
          type="button"
          onClick={() => {
            setEditingMoto(null);
            setSheetOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          <span>Ajouter une moto</span>
        </Button>
      </div>

      {/* Filtre par statut */}
      <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 overflow-x-auto max-w-full">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setStatutFilter(opt.id)}
            className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              statutFilter === opt.id
                ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {motos.length === 0 ? (
        <EmptyState
          icon={Bike}
          title="Aucune moto enregistrée"
          description="Ajoutez votre première moto avec son prix d'achat et sa plaque pour suivre ses recettes et son amortissement."
          actionLabel="Ajouter ma première moto"
          onAction={() => {
            setEditingMoto(null);
            setSheetOpen(true);
          }}
        />
      ) : enrichedMotos.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Aucun résultat"
          description="Aucune moto ne correspond aux critères de recherche ou au filtre sélectionné."
        />
      ) : (
        <>
          {/* Cartes sur mobile */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {enrichedMotos.map(({ moto, stats }) => (
              <Link
                key={moto.id}
                href={`/motos/fiche?id=${moto.id}`}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 block active:scale-[0.99] transition-transform"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-base font-bold text-slate-900 dark:text-slate-50">
                      {moto.plaque}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {moto.marque} {moto.modele}
                    </div>
                  </div>
                  <StatusBadge status={moto.statut} />
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">
                      Chauffeur
                    </div>
                    <div className="font-medium truncate mt-0.5">
                      {stats.chauffeurActuel?.nom ?? "Non affectée"}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">
                      Ce mois
                    </div>
                    <div className="font-mono font-medium mt-0.5">
                      {formatFCFA(stats.recettesCeMois, settings.currency)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-500 dark:text-slate-400">
                      Bénéfice net
                    </div>
                    <div
                      className={`font-mono font-semibold mt-0.5 ${
                        stats.beneficeNet < 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {formatFCFA(stats.beneficeNet, settings.currency)}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {/* Tableau sur desktop */}
          <div className="hidden md:block rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Plaque & Modèle</th>
                  <th className="px-4 py-3 text-left font-medium">Statut</th>
                  <th className="px-4 py-3 text-left font-medium">Chauffeur actuel</th>
                  <th className="px-4 py-3 text-right font-medium">Recettes du mois</th>
                  <th className="px-4 py-3 text-right font-medium">Bénéfice net</th>
                  <th className="px-4 py-3 text-right font-medium">Amorti</th>
                  <th className="px-4 py-3 text-right font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {enrichedMotos.map(({ moto, stats }) => (
                  <tr
                    key={moto.id}
                    onClick={() => router.push(`/motos/fiche?id=${moto.id}`)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {moto.plaque}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {moto.marque} {moto.modele}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={moto.statut} />
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300">
                      {stats.chauffeurActuel?.nom ?? (
                        <span className="text-slate-400">Non affectée</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs">
                      {formatFCFA(stats.recettesCeMois, settings.currency)}
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-mono text-xs font-semibold ${
                        stats.beneficeNet < 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {formatFCFA(stats.beneficeNet, settings.currency)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs">
                      {stats.amortissementPct} %
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <ChevronRight className="inline h-4 w-4 text-slate-400" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <MotoFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        editingMoto={editingMoto}
      />
    </div>
  );
}
