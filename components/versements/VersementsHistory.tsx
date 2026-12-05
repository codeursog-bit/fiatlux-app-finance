"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Pagination, usePagination } from "@/components/shared/Pagination";
import { Button } from "@/components/ui/button";
import {
  formatDateFR,
  formatFCFA,
  shiftAnchor,
  todayISO,
  versementRange,
  type VersementPeriod,
} from "@/src/lib/finance";
import type { Chauffeur, Moto, Recette } from "@/src/lib/types";

const PERIOD_LABELS: Record<VersementPeriod, string> = {
  week: "Semaine",
  month: "Mois",
  year: "Année",
  all: "Tout",
};

const MONTH_NAMES = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

/**
 * Historique des versements : filtre par semaine / mois / année, navigation entre périodes,
 * résumé chiffré et liste paginée par 10.
 */
export function VersementsHistory({
  recettes,
  motoById,
  chauffeurById,
  currency,
  weekStartsOn = 1,
  showMoto = true,
  showChauffeur = true,
  initialPeriod = "month",
}: {
  recettes: Recette[];
  motoById: Map<string, Moto>;
  chauffeurById: Map<string, Chauffeur>;
  currency: string;
  weekStartsOn?: 0 | 1;
  showMoto?: boolean;
  showChauffeur?: boolean;
  initialPeriod?: VersementPeriod;
}) {
  const [period, setPeriod] = useState<VersementPeriod>(initialPeriod);
  const [anchor, setAnchor] = useState(todayISO());

  const range = useMemo(
    () => (period === "all" ? null : versementRange(period, anchor, weekStartsOn)),
    [period, anchor, weekStartsOn]
  );

  const filtered = useMemo(
    () =>
      recettes.filter(
        (r) => !range || (r.date >= range.start && r.date <= range.end)
      ),
    [recettes, range]
  );

  const summary = useMemo(() => {
    let verse = 0;
    let attendu = 0;
    for (const r of filtered) {
      verse += r.montantVerse;
      attendu += r.montantAttendu;
    }
    return { verse, attendu, ecart: verse - attendu, count: filtered.length };
  }, [filtered]);

  // Résumé mois par mois quand on regarde une année entière
  const monthly = useMemo(() => {
    if (period !== "year") return [];
    const rows = Array.from({ length: 12 }, () => ({ verse: 0, count: 0 }));
    for (const r of filtered) {
      const m = Number(r.date.slice(5, 7)) - 1;
      if (m >= 0 && m < 12) {
        rows[m].verse += r.montantVerse;
        rows[m].count += 1;
      }
    }
    return rows;
  }, [filtered, period]);

  const pager = usePagination(filtered);

  const changePeriod = (p: VersementPeriod) => {
    setPeriod(p);
    pager.setPage(1);
  };
  const move = (delta: number) => {
    if (period === "all") return;
    setAnchor((a) => shiftAnchor(period, a, delta));
    pager.setPage(1);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 pt-4">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(PERIOD_LABELS) as VersementPeriod[]).map((p) => (
            <Button
              key={p}
              type="button"
              size="sm"
              variant={period === p ? "default" : "outline"}
              onClick={() => changePeriod(p)}
            >
              {PERIOD_LABELS[p]}
            </Button>
          ))}
        </div>

        {range && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => move(-1)}
              aria-label="Période précédente"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-[10rem] text-center text-sm font-medium">
              {range.label}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => move(1)}
              aria-label="Période suivante"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-4">
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 px-3 py-2">
          <div className="text-[11px] text-slate-500">Versements</div>
          <div className="font-mono font-bold">{summary.count}</div>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 px-3 py-2">
          <div className="text-[11px] text-slate-500">Total versé</div>
          <div className="font-mono font-bold">{formatFCFA(summary.verse, currency)}</div>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 px-3 py-2">
          <div className="text-[11px] text-slate-500">Total attendu</div>
          <div className="font-mono font-bold">{formatFCFA(summary.attendu, currency)}</div>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 px-3 py-2">
          <div className="text-[11px] text-slate-500">Écart</div>
          <div
            className={`font-mono font-bold ${
              summary.ecart < 0
                ? "text-red-600 dark:text-red-400"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {summary.ecart > 0 ? "+" : ""}
            {formatFCFA(summary.ecart, currency)}
          </div>
        </div>
      </div>

      {period === "year" && (
        <div className="mx-4 grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs">
          {monthly.map((m, i) => (
            <div
              key={MONTH_NAMES[i]}
              className="rounded-lg border border-slate-200 dark:border-slate-800 px-2 py-1.5"
            >
              <div className="text-slate-500">{MONTH_NAMES[i]}</div>
              <div className="font-mono font-semibold">
                {m.count === 0 ? "—" : formatFCFA(m.verse, currency)}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
        {filtered.length === 0 ? (
          <p className="p-6 text-sm text-slate-500 text-center">
            Aucun versement sur cette période.
          </p>
        ) : (
          pager.pageItems.map((r) => {
            const ecart = r.montantVerse - r.montantAttendu;
            return (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="min-w-0">
                  <div className="font-medium">
                    {formatDateFR(r.date)}
                    {showChauffeur && (
                      <> · {chauffeurById.get(r.chauffeurId)?.nom ?? "Chauffeur"}</>
                    )}
                    {showMoto && (
                      <span className="ml-1 font-mono text-xs text-slate-500">
                        {motoById.get(r.motoId)?.plaque ?? "Moto"}
                      </span>
                    )}
                  </div>
                  {r.note && <div className="text-xs text-slate-500">{r.note}</div>}
                </div>
                <div className="text-right font-mono">
                  <div className="font-semibold">{formatFCFA(r.montantVerse, currency)}</div>
                  {ecart !== 0 && (
                    <div
                      className={`text-xs ${ecart < 0 ? "text-red-500" : "text-emerald-500"}`}
                    >
                      {ecart > 0 ? "+" : ""}
                      {formatFCFA(ecart, currency)}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
      <Pagination
        page={pager.page}
        pageCount={pager.pageCount}
        total={pager.total}
        onPageChange={pager.setPage}
      />
    </div>
  );
}
