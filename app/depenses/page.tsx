"use client";

import { useMemo, useState } from "react";
import { Edit3, Plus, Receipt, Trash2 } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { toast } from "sonner";
import { DepenseFormSheet } from "@/components/depenses/DepenseFormSheet";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { Button } from "@/components/ui/button";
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
  useDepenses,
  useMotos,
} from "@/src/lib/hooks/useFleetData";
import { depensesRepo } from "@/src/lib/repositories";
import { syncNow } from "@/src/lib/sync";
import {
  DEPENSE_CATEGORIE_LABELS,
  type Depense,
  type DepenseCategorie,
} from "@/src/lib/types";

const DONUT_COLORS = [
  "#059669",
  "#d97706",
  "#0284c7",
  "#475569",
  "#16a34a",
  "#dc2626",
  "#94a3b8",
];

export default function DepensesPage() {
  const settings = useAppSettings();
  const depenses = useDepenses();
  const motos = useMotos() ?? EMPTY_LIST;

  const [motoFilter, setMotoFilter] = useState("all");
  const [catFilter, setCatFilter] = useState<"all" | DepenseCategorie>("all");
  const [periodFilter, setPeriodFilter] = useState<
    "all" | "month" | "3m" | "year"
  >("month");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Depense | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Depense | null>(null);

  const motoById = useMemo(
    () => new Map(motos.map((m) => [m.id, m])),
    [motos]
  );

  const filtered = useMemo(() => {
    if (!depenses) return [];
    const today = todayISO();
    let minDate = "";
    if (periodFilter === "month") minDate = `${today.slice(0, 7)}-01`;
    else if (periodFilter === "3m") minDate = addDaysISO(today, -90);
    else if (periodFilter === "year") minDate = `${today.slice(0, 4)}-01-01`;

    return depenses.filter((d) => {
      if (minDate && d.date < minDate) return false;
      if (motoFilter !== "all" && d.motoId !== motoFilter) return false;
      if (catFilter !== "all" && d.categorie !== catFilter) return false;
      return true;
    });
  }, [depenses, motoFilter, catFilter, periodFilter]);

  const totalFiltered = useMemo(
    () => filtered.reduce((s, d) => s + d.montant, 0),
    [filtered]
  );

  const categoryBreakdown = useMemo(() => {
    const map = new Map<DepenseCategorie, number>();
    for (const d of filtered) {
      map.set(d.categorie, (map.get(d.categorie) ?? 0) + d.montant);
    }
    return Array.from(map.entries())
      .map(([cat, value]) => ({
        id: cat,
        name: DEPENSE_CATEGORIE_LABELS[cat],
        value,
      }))
      .sort((a, b) => b.value - a.value);
  }, [filtered]);

  if (depenses === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  const currency = settings.currency;

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await depensesRepo.softDelete(deleteTarget.id);
    toast.success("Dépense supprimée");
    setDeleteTarget(null);
    void syncNow();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 self-start">
          {(
            [
              { id: "month", label: "Ce mois" },
              { id: "3m", label: "3 mois" },
              { id: "year", label: "Cette année" },
              { id: "all", label: "Tout" },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriodFilter(p.id)}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                periodFilter === p.id
                  ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              {p.label}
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
          <span>Ajouter une dépense</span>
        </Button>
      </div>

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

        <Select
          value={catFilter}
          onValueChange={(v) => setCatFilter(v as "all" | DepenseCategorie)}
        >
          <SelectTrigger aria-label="Filtrer par catégorie">
            <SelectValue placeholder="Toutes catégories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les catégories</SelectItem>
            {(Object.keys(DEPENSE_CATEGORIE_LABELS) as DepenseCategorie[]).map(
              (k) => (
                <SelectItem key={k} value={k}>
                  {DEPENSE_CATEGORIE_LABELS[k]}
                </SelectItem>
              )
            )}
          </SelectContent>
        </Select>
      </div>

      {/* Total + Répartition Donut */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-500">
              Total des dépenses filtrées
            </div>
            <div className="mt-2 font-mono text-3xl font-bold text-slate-900 dark:text-slate-50">
              {formatFCFA(totalFiltered, currency)}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {filtered.length} opération{filtered.length > 1 ? "s" : ""}
            </p>
          </div>

          <div className="mt-5 space-y-2">
            {categoryBreakdown.map((item, idx) => (
              <div
                key={item.id}
                className="flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-sm shrink-0"
                    style={{
                      backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length],
                    }}
                  />
                  <span>{item.name}</span>
                </div>
                <span className="font-mono font-medium">
                  {formatFCFA(item.value, currency)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
            Répartition par catégorie
          </h2>
          {categoryBreakdown.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-500">
              Aucune donnée à afficher
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryBreakdown}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={86}
                    paddingAngle={2}
                  >
                    {categoryBreakdown.map((entry, idx) => (
                      <Cell
                        key={entry.id}
                        fill={DONUT_COLORS[idx % DONUT_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#1e293b",
                      borderRadius: "0.75rem",
                      color: "#f8fafc",
                      fontSize: "12px",
                    }}
                    formatter={(val: unknown) =>
                      formatFCFA(Number(val) || 0, currency)
                    }
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="Aucune dépense enregistrée"
          description="Saisissez le carburant, les vidanges, les pièces détachées ou l'assurance pour suivre vos charges exactes."
          actionLabel="Ajouter une dépense"
          onAction={() => {
            setEditing(null);
            setSheetOpen(true);
          }}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((d) => {
            const moto = motoById.get(d.motoId);
            return (
              <div
                key={d.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="font-semibold">
                      {DEPENSE_CATEGORIE_LABELS[d.categorie]}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                      {moto?.plaque ?? "Moto"}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-xs text-slate-500">
                      {formatDateFR(d.date)}
                    </span>
                    {d.panneId && (
                      <span className="text-xs text-amber-600 dark:text-amber-400">
                        · Liée à une panne
                      </span>
                    )}
                  </div>
                  {d.note && (
                    <p className="mt-1 text-xs text-slate-500">{d.note}</p>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3">
                  <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400">
                    {formatFCFA(d.montant, currency)}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Modifier la dépense"
                      onClick={() => {
                        setEditing(d);
                        setSheetOpen(true);
                      }}
                    >
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Supprimer la dépense"
                      onClick={() => setDeleteTarget(d)}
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

      <DepenseFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        editingDepense={editing}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Supprimer cette dépense ?"
        description={
          deleteTarget
            ? `Confirmez la suppression de la dépense de ${formatFCFA(
                deleteTarget.montant,
                currency
              )}.`
            : ""
        }
        confirmLabel="Supprimer"
        onConfirm={handleDelete}
      />
    </div>
  );
}
