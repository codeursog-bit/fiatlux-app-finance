"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  Bike,
  Calendar,
  ChevronRight,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AnimatedNumber } from "@/components/shared/AnimatedNumber";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  buildTimeSeries,
  type ChartGranularity,
  computeDashboardMetrics,
  formatCompactNumber,
  formatDateFR,
  formatFCFA,
  type PeriodPreset,
  resolvePeriodRange,
  todayISO,
} from "@/src/lib/finance";
import {
  useAffectations,
  useAppSettings,
  useChauffeurs,
  useDepenses,
  useMotos,
  usePannes,
  useRecettes,
} from "@/src/lib/hooks/useFleetData";

const PERIOD_OPTIONS: Array<{ id: PeriodPreset; label: string }> = [
  { id: "today", label: "Aujourd'hui" },
  { id: "7d", label: "7 jours" },
  { id: "month", label: "Ce mois" },
  { id: "3m", label: "3 mois" },
  { id: "year", label: "Cette année" },
  { id: "custom", label: "Personnalisée" },
];

type SortKey =
  | "plaque"
  | "prixAchat"
  | "recettes"
  | "depenses"
  | "beneficeNet"
  | "amortissement"
  | "immobilisation";

function DeltaIndicator({ delta }: { delta: number | null }) {
  if (delta === null) {
    return (
      <span className="text-xs text-slate-500 dark:text-slate-400">
        Pas de comparaison antérieure
      </span>
    );
  }
  const positive = delta >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 font-mono text-xs font-medium ${
        positive
          ? "text-emerald-600 dark:text-emerald-400"
          : "text-red-600 dark:text-red-400"
      }`}
    >
      {positive ? (
        <ArrowUpRight className="h-3.5 w-3.5" />
      ) : (
        <ArrowDownRight className="h-3.5 w-3.5" />
      )}
      {positive ? `+${delta} %` : `${delta} %`} vs période préc.
    </span>
  );
}

export function DashboardView() {
  const router = useRouter();
  const settings = useAppSettings();
  const motos = useMotos();
  const chauffeurs = useChauffeurs();
  const affectations = useAffectations();
  const recettes = useRecettes();
  const depenses = useDepenses();
  const pannes = usePannes();

  const [period, setPeriod] = useState<PeriodPreset>("month");
  const [customStart, setCustomStart] = useState(() => {
    const t = todayISO();
    return `${t.slice(0, 7)}-01`;
  });
  const [customEnd, setCustomEnd] = useState(() => todayISO());
  const [granularity, setGranularity] = useState<ChartGranularity>("day");
  const [sortKey, setSortKey] = useState<SortKey>("beneficeNet");
  const [sortAsc, setSortAsc] = useState(false);

  const isLoading =
    motos === undefined ||
    chauffeurs === undefined ||
    affectations === undefined ||
    recettes === undefined ||
    depenses === undefined ||
    pannes === undefined;

  const range = useMemo(
    () => resolvePeriodRange(period, customStart, customEnd),
    [period, customStart, customEnd]
  );

  const metrics = useMemo(() => {
    if (isLoading) return null;
    return computeDashboardMetrics(range, {
      motos,
      chauffeurs,
      affectations,
      recettes,
      depenses,
      pannes,
    }, todayISO(), settings.weekStartsOn);
  }, [isLoading, range, motos, chauffeurs, affectations, recettes, depenses, pannes, settings.weekStartsOn]);

  const series = useMemo(() => {
    if (!recettes || !depenses) return [];
    return buildTimeSeries(range, granularity, recettes, depenses, settings.weekStartsOn);
  }, [range, granularity, recettes, depenses, settings.weekStartsOn]);

  const sortedRentabilite = useMemo(() => {
    if (!metrics) return [];
    const list = [...metrics.rentabiliteMotos];
    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === "plaque") {
        cmp = a.moto.plaque.localeCompare(b.moto.plaque);
      } else if (sortKey === "prixAchat") {
        cmp = a.moto.prixAchat - b.moto.prixAchat;
      } else if (sortKey === "recettes") {
        cmp = a.stats.recettesCumulees - b.stats.recettesCumulees;
      } else if (sortKey === "depenses") {
        cmp = a.stats.depensesCumulees - b.stats.depensesCumulees;
      } else if (sortKey === "beneficeNet") {
        cmp = a.stats.beneficeNet - b.stats.beneficeNet;
      } else if (sortKey === "amortissement") {
        cmp = a.stats.amortissementPct - b.stats.amortissementPct;
      } else {
        cmp = a.stats.joursImmobilisation - b.stats.joursImmobilisation;
      }
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [metrics, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  if (isLoading || !metrics) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-11 w-full max-w-xl" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Skeleton className="h-44 lg:col-span-5" />
          <Skeleton className="h-44 lg:col-span-7" />
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (motos.length === 0) {
    return (
      <div className="space-y-6">
        <EmptyState
          icon={Bike}
          title="Votre parc moto est encore vide"
          description="Ajoutez votre première moto ou chargez des données d'exemple dans les Paramètres pour visualiser la rentabilité, les recettes et les pannes."
          actionLabel="Ajouter ma première moto"
          onAction={() => router.push("/motos")}
        />
        <div className="text-center">
          <Link
            href="/parametres"
            className="inline-flex min-h-[44px] items-center text-sm font-medium text-emerald-600 dark:text-emerald-400 hover:underline underline-offset-4"
          >
            Ou charger le jeu de données de démonstration dans Paramètres
          </Link>
        </div>
      </div>
    );
  }

  const currency = settings.currency;
  const totalAlertesCount =
    metrics.alertes.motosEnPanne.length +
    metrics.alertes.impayesChauffeurs.length +
    metrics.alertes.motosSansRecetteAujourdHui.length +
    metrics.alertes.motosFaibleRentabilite.length;

  return (
    <div className="space-y-6">
      {/* Sélecteur de période */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 overflow-x-auto max-w-full">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setPeriod(opt.id);
                if (opt.id === "year" || opt.id === "3m") {
                  setGranularity("month");
                } else {
                  setGranularity("day");
                }
              }}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                period === opt.id
                  ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Calendar className="h-3.5 w-3.5 shrink-0" />
          <span>
            Du {formatDateFR(range.start)} au {formatDateFR(range.end)}
          </span>
        </div>
      </section>

      {period === "custom" && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center gap-2">
            <label htmlFor="custom-start" className="text-xs font-medium">
              Début
            </label>
            <Input
              id="custom-start"
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="w-auto"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="custom-end" className="text-xs font-medium">
              Fin
            </label>
            <Input
              id="custom-end"
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="w-auto"
            />
          </div>
        </div>
      )}

      {/* Rangée de KPI asymétrique (ancre focale Bénéfice net + métriques) */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-4"
      >
        {/* Ancre principale : Bénéfice net + amortissement global */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Bénéfice net de la période
              </span>
              <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div
              className={`mt-2 font-mono text-3xl sm:text-4xl font-bold tracking-tight ${
                metrics.beneficeNet < 0
                  ? "text-red-600 dark:text-red-400"
                  : "text-slate-900 dark:text-slate-50"
              }`}
            >
              <AnimatedNumber
                value={metrics.beneficeNet}
                formatter={(v) => formatFCFA(v, currency)}
              />
            </div>
            <div className="mt-1.5">
              <DeltaIndicator delta={metrics.beneficeDeltaPct} />
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Amortissement global de l&apos;investissement
              </span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {metrics.amortissementGlobalPct} %
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-500"
                style={{
                  width: `${Math.min(100, metrics.amortissementGlobalPct)}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Investissement total parc</span>
              <span className="font-mono">
                {formatFCFA(metrics.investissementTotal, currency)}
              </span>
            </div>
          </div>
        </div>

        {/* 4 métriques structurées à droite */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Recettes encaissées
            </span>
            <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-slate-50">
              <AnimatedNumber
                value={metrics.recettesTotal}
                formatter={(v) => formatFCFA(v, currency)}
              />
            </div>
            <div className="mt-1.5">
              <DeltaIndicator delta={metrics.recettesDeltaPct} />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Dépenses engagées
            </span>
            <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-slate-50">
              <AnimatedNumber
                value={metrics.depensesTotal}
                formatter={(v) => formatFCFA(v, currency)}
              />
            </div>
            <div className="mt-1.5">
              <DeltaIndicator delta={metrics.depensesDeltaPct} />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Taux de remplissage attendu
            </span>
            <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-slate-50">
              <AnimatedNumber
                value={metrics.tauxRemplissagePct}
                formatter={(v) => `${v} %`}
              />
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Attendu :{" "}
              <span className="font-mono">
                {formatFCFA(metrics.recettesAttenduesTotal, currency)}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              État opérationnel de la flotte
            </span>
            <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-slate-50">
              {motos.filter((m) => m.statut === "en_service").length} /{" "}
              {motos.filter((m) => m.statut !== "vendue").length}
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Motos actives en circulation
            </p>
          </div>
        </div>
      </motion.section>

      {/* Graphique principal Recettes vs Dépenses + À surveiller */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Recettes vs Dépenses
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Évolution des encaissements et sorties sur la période
              </p>
            </div>
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1 self-start">
              {(["day", "week", "month"] as ChartGranularity[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGranularity(g)}
                  className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    granularity === g
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  {g === "day" ? "Jour" : g === "week" ? "Semaine" : "Mois"}
                </button>
              ))}
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={series}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="rgba(148,163,184,0.18)"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) =>
                    v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                  }
                  width={44}
                />
                <Tooltip
                  cursor={{ fill: "rgba(148,163,184,0.08)" }}
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#1e293b",
                    borderRadius: "0.75rem",
                    color: "#f8fafc",
                    fontSize: "12px",
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    formatFCFA(Number(value) || 0, currency),
                    name === "recettes" ? "Recettes" : "Dépenses",
                  ]}
                />
                <Bar
                  dataKey="recettes"
                  name="recettes"
                  fill="#059669"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="depenses"
                  name="depenses"
                  fill="#d97706"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Bloc À surveiller */}
        <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              À surveiller
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {totalAlertesCount} alerte{totalAlertesCount > 1 ? "s" : ""}
            </span>
          </div>

          <div className="space-y-3 flex-1 overflow-y-auto max-h-72 pr-1">
            {totalAlertesCount === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                Aucune anomalie détectée aujourd&apos;hui.
              </p>
            ) : (
              <>
                {metrics.alertes.motosEnPanne.map(({ moto, jours, critique }) => (
                  <Link
                    key={`panne-${moto.id}`}
                    href={`/motos/fiche?id=${moto.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <AlertTriangle
                          className={`h-4 w-4 shrink-0 ${
                            critique ? "text-red-500" : "text-amber-500"
                          }`}
                        />
                        <span className="font-mono truncate">{moto.plaque}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        En panne · {jours} jour{jours > 1 ? "s" : ""} d&apos;arrêt
                        {critique ? " (critique > 7 j)" : ""}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </Link>
                ))}

                {metrics.alertes.impayesChauffeurs.slice(0, 4).map(({ chauffeur, montant }) => (
                  <Link
                    key={`impaye-${chauffeur.id}`}
                    href={`/chauffeurs/fiche?id=${chauffeur.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <Wallet className="h-4 w-4 shrink-0 text-amber-500" />
                        <span className="truncate">{chauffeur.nom}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Impayé cumulé :{" "}
                        <span className="font-mono font-semibold text-red-600 dark:text-red-400">
                          {formatFCFA(montant, currency)}
                        </span>
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </Link>
                ))}

                {metrics.alertes.motosSansRecetteAujourdHui.map((moto) => (
                  <Link
                    key={`missing-${moto.id}`}
                    href="/recettes"
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <Bike className="h-4 w-4 shrink-0 text-slate-500" />
                        <span className="font-mono truncate">{moto.plaque}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Aucun versement saisi aujourd&apos;hui
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </Link>
                ))}

                {metrics.alertes.motosFaibleRentabilite.map(({ moto, beneficeNet }) => (
                  <Link
                    key={`low-${moto.id}`}
                    href={`/motos/fiche?id=${moto.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                        <span className="font-mono truncate">{moto.plaque}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Net négatif sur 30 jours ·{" "}
                        <span className="font-mono">{formatFCFA(beneficeNet, currency)}</span>
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </Link>
                ))}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Classements : Motos, Chauffeurs, Meilleurs jours / semaines / mois */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Top Motos */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold">Motos les plus rentables</h2>
            <Bike className="h-4 w-4 text-slate-400" />
          </div>
          {metrics.topMotos.length === 0 ? (
            <p className="text-xs text-slate-500">Aucune donnée sur la période.</p>
          ) : (
            <div className="space-y-3">
              {metrics.topMotos.slice(0, 5).map(({ moto, beneficeNet }) => {
                const maxVal = Math.max(
                  1,
                  ...metrics.topMotos.map((t) => Math.max(0, t.beneficeNet))
                );
                const barW = Math.max(0, Math.round((beneficeNet / maxVal) * 100));
                return (
                  <Link
                    key={moto.id}
                    href={`/motos/fiche?id=${moto.id}`}
                    className="block space-y-1.5 group"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 truncate">
                        <span className="font-mono">{moto.plaque}</span> ·{" "}
                        {moto.marque}
                      </span>
                      <span
                        className={`font-mono font-semibold shrink-0 ${
                          beneficeNet < 0
                            ? "text-red-600 dark:text-red-400"
                            : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {formatFCFA(beneficeNet, currency)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          beneficeNet < 0 ? "bg-red-500" : "bg-emerald-500"
                        }`}
                        style={{ width: `${barW}%` }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Chauffeurs */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold">Meilleurs chauffeurs</h2>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          {metrics.topChauffeurs.length === 0 ? (
            <p className="text-xs text-slate-500">Aucun versement sur la période.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {metrics.topChauffeurs
                .slice(0, 5)
                .map(({ chauffeur, totalVerse, tauxRegularite }) => (
                  <Link
                    key={chauffeur.id}
                    href={`/chauffeurs/fiche?id=${chauffeur.id}`}
                    className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0 hover:opacity-80 transition-opacity"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {chauffeur.nom}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Régularité :{" "}
                        <span className="font-mono">{tauxRegularite} %</span>
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                      {formatFCFA(totalVerse, currency)}
                    </span>
                  </Link>
                ))}
            </div>
          )}
        </div>

        {/* Meilleurs jours, semaines, mois */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-base font-semibold">Meilleurs créneaux</h2>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Moyenne par jour de la semaine
            </p>
            <div className="space-y-1.5">
              {metrics.meilleursJoursSemaine.slice(0, 4).map((d) => (
                <div
                  key={d.jour}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="text-slate-700 dark:text-slate-300">
                    {d.jour}
                  </span>
                  <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                    {formatFCFA(d.moyenne, currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-slate-500 dark:text-slate-400 mb-1">
                Meilleure semaine
              </p>
              {metrics.meilleuresSemaines[0] ? (
                <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {metrics.meilleuresSemaines[0].semaine} ·{" "}
                  {formatCompactNumber(metrics.meilleuresSemaines[0].total)}
                </p>
              ) : (
                <p className="text-slate-400">—</p>
              )}
            </div>
            <div>
              <p className="text-slate-500 dark:text-slate-400 mb-1">
                Meilleur mois
              </p>
              {metrics.meilleursMois[0] ? (
                <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 capitalize">
                  {metrics.meilleursMois[0].mois}
                </p>
              ) : (
                <p className="text-slate-400">—</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Tableau comparatif : Rentabilité cumulée par moto */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Rentabilité cumulée par moto
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Comparatif depuis la date d&apos;achat (cliquez sur une colonne pour trier)
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/motos">Gérer le parc</Link>
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 text-left font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort("plaque")}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Moto <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-left font-medium">Statut</th>
                <th className="px-4 py-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort("prixAchat")}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Achat <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort("recettes")}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Recettes <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort("depenses")}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Dépenses <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort("beneficeNet")}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Bénéfice net <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort("amortissement")}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Amorti <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort("immobilisation")}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Arrêts <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sortedRentabilite.map(({ moto, stats }) => (
                <tr
                  key={moto.id}
                  onClick={() => router.push(`/motos/fiche?id=${moto.id}`)}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                >
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {moto.plaque}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {moto.marque} {moto.modele}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <StatusBadge status={moto.statut} />
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {formatFCFA(moto.prixAchat, currency)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {formatFCFA(stats.recettesCumulees, currency)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {formatFCFA(stats.depensesCumulees, currency)}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-mono text-xs font-semibold whitespace-nowrap ${
                      stats.beneficeNet < 0
                        ? "text-red-600 dark:text-red-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {formatFCFA(stats.beneficeNet, currency)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs whitespace-nowrap">
                    {stats.amortissementPct} %
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {stats.joursImmobilisation} j
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
