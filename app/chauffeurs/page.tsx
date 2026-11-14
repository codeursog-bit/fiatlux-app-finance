"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Plus, Search, Users } from "lucide-react";
import { ChauffeurFormSheet } from "@/components/chauffeurs/ChauffeurFormSheet";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { computeChauffeurStats, formatFCFA } from "@/src/lib/finance";
import {
  EMPTY_LIST,
  useAffectations,
  useAppSettings,
  useChauffeurs,
  useMotos,
  useRecettes,
} from "@/src/lib/hooks/useFleetData";
import type { Chauffeur } from "@/src/lib/types";

export default function ChauffeursPage() {
  const router = useRouter();
  const settings = useAppSettings();
  const chauffeurs = useChauffeurs();
  const motos = useMotos() ?? EMPTY_LIST;
  const affectations = useAffectations() ?? EMPTY_LIST;
  const recettes = useRecettes() ?? EMPTY_LIST;

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"tous" | "actifs" | "inactifs">("tous");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Chauffeur | null>(null);

  const enriched = useMemo(() => {
    if (!chauffeurs) return [];
    const q = search.trim().toLowerCase();
    return chauffeurs
      .filter((c) => {
        if (filter === "actifs" && !c.actif) return false;
        if (filter === "inactifs" && c.actif) return false;
        if (!q) return true;
        return (
          c.nom.toLowerCase().includes(q) ||
          c.telephone.toLowerCase().includes(q)
        );
      })
      .map((chauffeur) => ({
        chauffeur,
        stats: computeChauffeurStats(chauffeur, recettes, affectations, motos),
      }));
  }, [chauffeurs, search, filter, recettes, affectations, motos]);

  if (chauffeurs === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const currency = settings.currency;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par nom ou téléphone..."
            className="pl-10"
          />
        </div>

        <Button
          type="button"
          onClick={() => {
            setEditing(null);
            setSheetOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          <span>Ajouter un chauffeur</span>
        </Button>
      </div>

      <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
        {(
          [
            { id: "tous", label: "Tous" },
            { id: "actifs", label: "Actifs" },
            { id: "inactifs", label: "Inactifs" },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setFilter(opt.id)}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              filter === opt.id
                ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {chauffeurs.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Aucun chauffeur enregistré"
          description="Ajoutez vos chauffeurs et définissez leur versement journalier attendu pour suivre leur régularité et leurs impayés."
          actionLabel="Ajouter mon premier chauffeur"
          onAction={() => {
            setEditing(null);
            setSheetOpen(true);
          }}
        />
      ) : enriched.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Aucun résultat"
          description="Aucun chauffeur ne correspond à votre recherche."
        />
      ) : (
        <>
          {/* Mobile cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {enriched.map(({ chauffeur, stats }) => (
              <Link
                key={chauffeur.id}
                href={`/chauffeurs/fiche?id=${chauffeur.id}`}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 block"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-50">
                      {chauffeur.nom}
                    </div>
                    <div className="font-mono text-xs text-slate-500 mt-0.5">
                      {chauffeur.telephone}
                    </div>
                  </div>
                  <StatusBadge status={chauffeur.actif ? "actif" : "inactif"} />
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-slate-500">Moto</div>
                    <div className="font-mono font-medium mt-0.5">
                      {stats.motoActuelle?.plaque ?? "Aucune"}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Attendu/j</div>
                    <div className="font-mono mt-0.5">
                      {formatFCFA(chauffeur.versementJournalier, currency)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-500">Impayés</div>
                    <div
                      className={`font-mono font-semibold mt-0.5 ${
                        stats.impayes > 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {formatFCFA(stats.impayes, currency)}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Chauffeur</th>
                  <th className="px-4 py-3 text-left font-medium">Téléphone</th>
                  <th className="px-4 py-3 text-left font-medium">Moto actuelle</th>
                  <th className="px-4 py-3 text-left font-medium">Statut</th>
                  <th className="px-4 py-3 text-right font-medium">Attendu / jour</th>
                  <th className="px-4 py-3 text-right font-medium">Impayés</th>
                  <th className="px-4 py-3 text-right font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {enriched.map(({ chauffeur, stats }) => (
                  <tr
                    key={chauffeur.id}
                    onClick={() => router.push(`/chauffeurs/fiche?id=${chauffeur.id}`)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                      {chauffeur.nom}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {chauffeur.telephone}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs">
                      {stats.motoActuelle?.plaque ?? (
                        <span className="font-sans text-slate-400">Aucune</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge
                        status={chauffeur.actif ? "actif" : "inactif"}
                      />
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs">
                      {formatFCFA(chauffeur.versementJournalier, currency)}
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-mono text-xs font-semibold ${
                        stats.impayes > 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {formatFCFA(stats.impayes, currency)}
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

      <ChauffeurFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        editingChauffeur={editing}
      />
    </div>
  );
}
