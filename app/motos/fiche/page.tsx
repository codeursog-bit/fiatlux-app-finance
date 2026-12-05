"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Bike,
  Edit3,
  Tag,
  Trash2,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { AssignModal } from "@/components/motos/AssignModal";
import { MotoFormSheet } from "@/components/motos/MotoFormSheet";
import { MotoInfoCard } from "@/components/motos/MotoInfoCard";
import { Pagination, usePagination } from "@/components/shared/Pagination";
import { VersementsHistory } from "@/components/versements/VersementsHistory";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  computeMotoStats,
  computePanneImmobilisation,
  formatCompactNumber,
  formatDateFR,
  formatFCFA,
  getExpectedDailyForMoto,
} from "@/src/lib/finance";
import {
  EMPTY_LIST,
  useAffectations,
  useAppSettings,
  useChauffeurs,
  useDepenses,
  useMoto,
  usePannes,
  useRecettes,
} from "@/src/lib/hooks/useFleetData";
import { motosRepo } from "@/src/lib/repositories";
import { syncNow } from "@/src/lib/sync";
import {
  DEPENSE_CATEGORIE_LABELS,
  MOTO_STATUT_LABELS,
  type MotoStatut,
} from "@/src/lib/types";

function MotoDetailContent({ id }: { id: string }) {
  const router = useRouter();
  const settings = useAppSettings();

  const moto = useMoto(id);
  const chauffeurs = useChauffeurs() ?? EMPTY_LIST;
  const affectations = useAffectations() ?? EMPTY_LIST;
  const recettes = useRecettes() ?? EMPTY_LIST;
  const depenses = useDepenses() ?? EMPTY_LIST;
  const pannes = usePannes() ?? EMPTY_LIST;

  const [editOpen, setEditOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [sellOpen, setSellOpen] = useState(false);
  const [prixVenteStr, setPrixVenteStr] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);

  const stats = useMemo(() => {
    if (!moto) return null;
    return computeMotoStats(
      moto,
      recettes,
      depenses,
      pannes,
      affectations,
      chauffeurs
    );
  }, [moto, recettes, depenses, pannes, affectations, chauffeurs]);

  const motoRecettes = useMemo(
    () => recettes.filter((r) => r.motoId === id),
    [recettes, id]
  );
  const motoDepenses = useMemo(
    () => depenses.filter((d) => d.motoId === id),
    [depenses, id]
  );
  const motoPannes = useMemo(
    () => pannes.filter((p) => p.motoId === id),
    [pannes, id]
  );
  const motoAffectations = useMemo(
    () => affectations.filter((a) => a.motoId === id),
    [affectations, id]
  );

  const dailyExpected = useMemo(
    () => getExpectedDailyForMoto(id, affectations, chauffeurs, recettes),
    [id, affectations, chauffeurs, recettes]
  );

  const chauffeurById = useMemo(
    () => new Map(chauffeurs.map((c) => [c.id, c])),
    [chauffeurs]
  );

  const motoById = useMemo(
    () => (moto ? new Map([[moto.id, moto]]) : new Map()),
    [moto]
  );

  // Pagination par 10 sur les onglets (les versements ont leur propre pagination)
  const depensesPager = usePagination(motoDepenses);
  const pannesPager = usePagination(motoPannes);
  const affectationsPager = usePagination(motoAffectations);

  if (moto === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  if (moto === null || !stats) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" asChild>
          <Link href="/motos">
            <ArrowLeft className="h-4 w-4" />
            <span>Retour aux motos</span>
          </Link>
        </Button>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
          <p className="text-base font-semibold">Moto introuvable</p>
          <p className="mt-1 text-sm text-slate-500">
            Cette fiche a peut-être été supprimée.
          </p>
        </div>
      </div>
    );
  }

  const currency = settings.currency;

  const handleStatutChange = async (next: MotoStatut) => {
    if (next === "vendue") {
      setPrixVenteStr(moto.prixVente ? String(moto.prixVente) : "");
      setSellOpen(true);
      return;
    }
    await motosRepo.updateStatut(moto.id, next);
    toast.success(`Statut mis à jour : ${MOTO_STATUT_LABELS[next]}`);
    void syncNow();
  };

  const handleSellConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(prixVenteStr.replace(/\D/g, "") || "0", 10);
    await motosRepo.updateStatut(moto.id, "vendue", num > 0 ? num : null);
    toast.success("Moto marquée comme vendue");
    setSellOpen(false);
    void syncNow();
  };

  const handleDelete = async () => {
    await motosRepo.softDelete(moto.id);
    toast.success("Moto supprimée");
    void syncNow();
    router.replace("/motos");
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/motos">
            <ArrowLeft className="h-4 w-4" />
            <span>Motos</span>
          </Link>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAssignOpen(true)}
          >
            <UserPlus className="h-4 w-4" />
            <span>Affecter un chauffeur</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEditOpen(true)}
          >
            <Edit3 className="h-4 w-4" />
            <span>Modifier</span>
          </Button>
          {moto.statut !== "vendue" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setPrixVenteStr("");
                setSellOpen(true);
              }}
            >
              <Tag className="h-4 w-4" />
              <span>Marquer vendue</span>
            </Button>
          )}
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            <span>Supprimer</span>
          </Button>
        </div>
      </div>

      {/* En-tête fiche moto */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row gap-5">
          <div className="h-32 w-full sm:w-44 shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
            {moto.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={moto.photo}
                alt={`Moto ${moto.plaque}`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <Bike className="h-10 w-10 text-slate-400" aria-hidden="true" />
            )}
          </div>

          <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2 className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                  {moto.plaque}
                </h2>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                  {moto.marque} {moto.modele} · Achetée le{" "}
                  {formatDateFR(moto.dateAchat)} pour{" "}
                  <span className="font-mono font-semibold">
                    {formatFCFA(moto.prixAchat, currency)}
                  </span>
                </p>
              </div>

              <div className="w-full sm:w-48">
                <Select
                  value={moto.statut}
                  onValueChange={(v) => void handleStatutChange(v as MotoStatut)}
                >
                  <SelectTrigger aria-label="Changer le statut">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(MOTO_STATUT_LABELS) as MotoStatut[]).map(
                      (k) => (
                        <SelectItem key={k} value={k}>
                          {MOTO_STATUT_LABELS[k]}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Chauffeur actuel :{" "}
                {stats.chauffeurActuel ? (
                  <Link
                    href={`/chauffeurs/fiche?id=${stats.chauffeurActuel.id}`}
                    className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    {stats.chauffeurActuel.nom}
                  </Link>
                ) : (
                  <strong className="text-slate-700 dark:text-slate-200">
                    Aucun
                  </strong>
                )}
              </span>
              {moto.statut === "vendue" && moto.prixVente != null && (
                <span>
                  · Vendue pour{" "}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {formatFCFA(moto.prixVente, currency)}
                  </strong>
                </span>
              )}
              {moto.notes && <span>· {moto.notes}</span>}
            </div>
          </div>
        </div>
      </section>

      <MotoInfoCard
        moto={moto}
        currency={currency}
        onEdit={() => setEditOpen(true)}
      />

      {/* 4 indicateurs clés + barre d'amortissement */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Recettes cumulées
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 dark:text-slate-50">
            {formatFCFA(stats.recettesCumulees, currency)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Dépenses cumulées
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 dark:text-slate-50">
            {formatFCFA(stats.depensesCumulees, currency)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Bénéfice net d&apos;exploitation
          </div>
          <div
            className={`mt-1.5 font-mono text-xl font-bold ${
              stats.beneficeNet < 0
                ? "text-red-600 dark:text-red-400"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {formatFCFA(stats.beneficeNet, currency)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Amortissement achat</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {stats.amortissementPct} %
            </span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
              style={{ width: `${Math.min(100, stats.amortissementPct)}%` }}
            />
          </div>
          <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            {stats.resultatGlobal >= 0
              ? `Achat amorti (+${formatFCFA(stats.resultatGlobal, currency)})`
              : `Reste à amortir : ${formatFCFA(
                  Math.abs(stats.resultatGlobal),
                  currency
                )}`}
          </div>
        </div>
      </section>

      {/* Onglets historiques */}
      <Tabs defaultValue="recettes">
        <TabsList>
          <TabsTrigger value="recettes">
            Recettes ({motoRecettes.length})
          </TabsTrigger>
          <TabsTrigger value="depenses">
            Dépenses ({motoDepenses.length})
          </TabsTrigger>
          <TabsTrigger value="pannes">
            Pannes ({motoPannes.length})
          </TabsTrigger>
          <TabsTrigger value="chauffeurs">
            Chauffeurs ({motoAffectations.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="recettes">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pb-0">
            <VersementsHistory
              recettes={motoRecettes}
              motoById={motoById}
              chauffeurById={chauffeurById}
              currency={currency}
              weekStartsOn={settings.weekStartsOn}
              showMoto={false}
            />
          </div>
        </TabsContent>

        <TabsContent value="depenses">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {motoDepenses.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                Aucune dépense enregistrée pour cette moto.
              </p>
            ) : (
              depensesPager.pageItems.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div>
                    <div className="font-medium">
                      {DEPENSE_CATEGORIE_LABELS[d.categorie]} ·{" "}
                      {formatDateFR(d.date)}
                    </div>
                    {d.note && (
                      <div className="text-xs text-slate-500">{d.note}</div>
                    )}
                  </div>
                  <div className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                    {formatFCFA(d.montant, currency)}
                  </div>
                </div>
              ))
            )}
            <Pagination
              page={depensesPager.page}
              pageCount={depensesPager.pageCount}
              total={depensesPager.total}
              onPageChange={depensesPager.setPage}
            />
          </div>
        </TabsContent>

        <TabsContent value="pannes">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {motoPannes.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                Aucune panne déclarée pour cette moto.
              </p>
            ) : (
              pannesPager.pageItems.map((p) => {
                const immob = computePanneImmobilisation(p, dailyExpected);
                return (
                  <div
                    key={p.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={p.statut} />
                        <span className="font-medium">{p.description}</span>
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        Du {formatDateFR(p.dateDebut)}
                        {p.dateFin ? ` au ${formatDateFR(p.dateFin)}` : " (en cours)"} ·{" "}
                        {immob.jours} jour{immob.jours > 1 ? "s" : ""} d&apos;arrêt · Manque à gagner :{" "}
                        <span className="font-mono">
                          {formatFCFA(immob.manqueAGagner, currency)}
                        </span>
                      </div>
                    </div>
                    <div className="font-mono text-xs font-semibold">
                      Coût :{" "}
                      {formatFCFA(p.coutReel ?? p.coutEstime, currency)}
                    </div>
                  </div>
                );
              })
            )}
            <Pagination
              page={pannesPager.page}
              pageCount={pannesPager.pageCount}
              total={pannesPager.total}
              onPageChange={pannesPager.setPage}
            />
          </div>
        </TabsContent>

        <TabsContent value="chauffeurs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {motoAffectations.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                Aucun historique d&apos;affectation.
              </p>
            ) : (
              affectationsPager.pageItems.map((a) => {
                const driver = chauffeurById.get(a.chauffeurId);
                return (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div>
                      <Link
                        href={`/chauffeurs/fiche?id=${a.chauffeurId}`}
                        className="font-medium hover:text-emerald-600 dark:hover:text-emerald-400"
                      >
                        {driver?.nom ?? "Chauffeur supprimé"}
                      </Link>
                      <div className="text-xs text-slate-500">
                        Depuis le {formatDateFR(a.dateDebut)}
                        {a.dateFin ? ` jusqu'au ${formatDateFR(a.dateFin)}` : ""}
                      </div>
                    </div>
                    <StatusBadge status={a.dateFin ? "inactif" : "actif"} />
                  </div>
                );
              })
            )}
            <Pagination
              page={affectationsPager.page}
              pageCount={affectationsPager.pageCount}
              total={affectationsPager.total}
              onPageChange={affectationsPager.setPage}
            />
          </div>
        </TabsContent>
      </Tabs>

      <MotoFormSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        editingMoto={moto}
      />

      <AssignModal
        open={assignOpen}
        onOpenChange={setAssignOpen}
        fixedMotoId={moto.id}
      />

      <Dialog open={sellOpen} onOpenChange={setSellOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Marquer la moto {moto.plaque} comme vendue</DialogTitle>
            <DialogDescription>
              Le prix de vente sera comptabilisé dans le calcul de récupération de votre investissement.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSellConfirm} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sell-price">Prix de vente ({currency})</Label>
              <Input
                id="sell-price"
                inputMode="numeric"
                value={
                  prixVenteStr
                    ? formatCompactNumber(
                        parseInt(prixVenteStr.replace(/\D/g, "") || "0", 10)
                      )
                    : ""
                }
                onChange={(e) =>
                  setPrixVenteStr(e.target.value.replace(/\D/g, ""))
                }
                placeholder="350 000"
                className="font-mono"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSellOpen(false)}
              >
                Annuler
              </Button>
              <Button type="submit">Confirmer la vente</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Supprimer la moto ${moto.plaque} ?`}
        description="La moto sera retirée des vues actives (suppression douce). Les historiques financiers associés restent préservés."
        confirmLabel="Supprimer"
        onConfirm={handleDelete}
      />
    </div>
  );
}

function MotoDetailFromQuery() {
  const id = useSearchParams().get("id") ?? "";
  return <MotoDetailContent id={id} />;
}

/**
 * Route fixe (/motos/fiche?id=…) : contrairement à /motos/[id], elle peut être mise en cache
 * par l'application hors ligne et s'ouvre donc même après un rechargement sans internet.
 */
export default function MotoDetailPage() {
  return (
    <Suspense fallback={null}>
      <MotoDetailFromQuery />
    </Suspense>
  );
}
