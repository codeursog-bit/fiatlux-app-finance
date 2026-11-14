"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Bike,
  Edit3,
  MessageCircle,
  Phone,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { ChauffeurFormSheet } from "@/components/chauffeurs/ChauffeurFormSheet";
import { AssignModal } from "@/components/motos/AssignModal";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  computeChauffeurStats,
  formatDateFR,
  formatFCFA,
} from "@/src/lib/finance";
import {
  EMPTY_LIST,
  useAffectations,
  useAppSettings,
  useChauffeur,
  useMotos,
  useRecettes,
} from "@/src/lib/hooks/useFleetData";
import { chauffeursRepo } from "@/src/lib/repositories";
import { syncNow } from "@/src/lib/sync";

function ChauffeurDetailContent({ id }: { id: string }) {
  const router = useRouter();
  const settings = useAppSettings();

  const chauffeur = useChauffeur(id);
  const motos = useMotos() ?? EMPTY_LIST;
  const affectations = useAffectations() ?? EMPTY_LIST;
  const recettes = useRecettes() ?? EMPTY_LIST;

  const [editOpen, setEditOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const stats = useMemo(() => {
    if (!chauffeur) return null;
    return computeChauffeurStats(chauffeur, recettes, affectations, motos);
  }, [chauffeur, recettes, affectations, motos]);

  const driverAffectations = useMemo(
    () => affectations.filter((a) => a.chauffeurId === id),
    [affectations, id]
  );
  const driverRecettes = useMemo(
    () => recettes.filter((r) => r.chauffeurId === id),
    [recettes, id]
  );
  const motoById = useMemo(
    () => new Map(motos.map((m) => [m.id, m])),
    [motos]
  );

  if (chauffeur === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  if (chauffeur === null || !stats) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/chauffeurs">
            <ArrowLeft className="h-4 w-4" />
            <span>Chauffeurs</span>
          </Link>
        </Button>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
          <p className="text-base font-semibold">Chauffeur introuvable</p>
        </div>
      </div>
    );
  }

  const currency = settings.currency;
  const cleanPhoneDigits = chauffeur.telephone.replace(/[^\d]/g, "");
  const whatsappText = encodeURIComponent(
    stats.impayes > 0
      ? `Bonjour ${chauffeur.nom}, petit rappel concernant votre solde de versements en attente de ${formatFCFA(
          stats.impayes,
          currency
        )} (${settings.businessName}). Merci de faire le point aujourd'hui.`
      : `Bonjour ${chauffeur.nom}, message de ${settings.businessName}.`
  );
  const whatsappUrl = `https://wa.me/${cleanPhoneDigits}?text=${whatsappText}`;

  const handleDelete = async () => {
    await chauffeursRepo.softDelete(chauffeur.id);
    toast.success("Chauffeur supprimé");
    void syncNow();
    router.replace("/chauffeurs");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/chauffeurs">
            <ArrowLeft className="h-4 w-4" />
            <span>Chauffeurs</span>
          </Link>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href={`tel:${chauffeur.telephone.replace(/\s+/g, "")}`}>
              <Phone className="h-4 w-4" />
              <span>Appeler</span>
            </a>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="h-4 w-4" />
              <span>Relancer sur WhatsApp</span>
            </a>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAssignOpen(true)}
          >
            <Bike className="h-4 w-4" />
            <span>Affecter une moto</span>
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

      {/* En-tête chauffeur */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold tracking-tight">
              {chauffeur.nom}
            </h2>
            <StatusBadge status={chauffeur.actif ? "actif" : "inactif"} />
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            <span className="font-mono">{chauffeur.telephone}</span>
            {chauffeur.pieceIdentite && ` · Pièce : ${chauffeur.pieceIdentite}`} · Attendu :{" "}
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {formatFCFA(chauffeur.versementJournalier, currency)}/jour
            </span>
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 text-sm">
          <div className="text-xs text-slate-500">Moto actuelle</div>
          {stats.motoActuelle ? (
            <Link
              href={`/motos/fiche?id=${stats.motoActuelle.id}`}
              className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              {stats.motoActuelle.plaque} · {stats.motoActuelle.marque}
            </Link>
          ) : (
            <span className="text-slate-500">Aucune moto affectée</span>
          )}
        </div>
      </section>

      {/* 5 indicateurs */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">Total versé</div>
          <div className="mt-1 font-mono text-lg font-bold">
            {formatFCFA(stats.totalVerse, currency)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">Total attendu</div>
          <div className="mt-1 font-mono text-lg font-bold">
            {formatFCFA(stats.totalAttendu, currency)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">Impayés cumulés</div>
          <div
            className={`mt-1 font-mono text-lg font-bold ${
              stats.impayes > 0
                ? "text-red-600 dark:text-red-400"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {formatFCFA(stats.impayes, currency)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">Taux de régularité</div>
          <div className="mt-1 font-mono text-lg font-bold">
            {stats.tauxRegularite} %
          </div>
        </div>
        <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">Meilleur jour</div>
          <div className="mt-1 font-mono text-lg font-bold">
            {stats.meilleurJour
              ? formatFCFA(stats.meilleurJour.montant, currency)
              : "—"}
          </div>
          {stats.meilleurJour && (
            <div className="text-[11px] text-slate-500">
              {formatDateFR(stats.meilleurJour.date)}
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Frise d'affectations */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h3 className="text-base font-semibold mb-4">
            Historique des affectations
          </h3>
          {driverAffectations.length === 0 ? (
            <p className="text-sm text-slate-500">Aucune affectation enregistrée.</p>
          ) : (
            <ol className="divide-y divide-slate-100 dark:divide-slate-800">
              {driverAffectations.map((a) => {
                const moto = motoById.get(a.motoId);
                return (
                  <li
                    key={a.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-start gap-3"
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        a.dateFin === null
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      <Bike className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={`/motos/fiche?id=${a.motoId}`}
                          className="font-mono text-sm font-semibold hover:text-emerald-600 dark:hover:text-emerald-400 truncate"
                        >
                          {moto?.plaque ?? "Moto supprimée"}
                        </Link>
                        <StatusBadge status={a.dateFin ? "inactif" : "actif"} />
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Du {formatDateFR(a.dateDebut)}
                        {a.dateFin
                          ? ` au ${formatDateFR(a.dateFin)}`
                          : " · En cours"}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* Historique des versements */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-base font-semibold">
              Historique des versements ({driverRecettes.length})
            </h3>
          </div>
          {driverRecettes.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 text-center">
              Aucun versement enregistré pour ce chauffeur.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
              {driverRecettes.map((r) => {
                const ecart = r.montantVerse - r.montantAttendu;
                const moto = motoById.get(r.motoId);
                return (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
                  >
                    <div>
                      <div className="font-medium">
                        {formatDateFR(r.date)} ·{" "}
                        <span className="font-mono text-xs text-slate-500">
                          {moto?.plaque ?? "Moto"}
                        </span>
                      </div>
                      {r.note && (
                        <div className="text-xs text-slate-500">{r.note}</div>
                      )}
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-semibold">
                        {formatFCFA(r.montantVerse, currency)}
                      </div>
                      <div
                        className={`text-xs ${
                          ecart < 0
                            ? "text-red-500"
                            : ecart > 0
                            ? "text-emerald-500"
                            : "text-slate-400"
                        }`}
                      >
                        Attendu : {formatFCFA(r.montantAttendu, currency)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <ChauffeurFormSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        editingChauffeur={chauffeur}
      />

      <AssignModal
        open={assignOpen}
        onOpenChange={setAssignOpen}
        fixedChauffeurId={chauffeur.id}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Supprimer ${chauffeur.nom} ?`}
        description="Le chauffeur sera retiré des listes actives (suppression douce). Les versements existants restent conservés."
        confirmLabel="Supprimer"
        onConfirm={handleDelete}
      />
    </div>
  );
}

function ChauffeurDetailFromQuery() {
  const id = useSearchParams().get("id") ?? "";
  return <ChauffeurDetailContent id={id} />;
}

/**
 * Route fixe (/chauffeurs/fiche?id=…) : contrairement à /chauffeurs/[id], elle peut être mise en cache
 * par l'application hors ligne et s'ouvre donc même après un rechargement sans internet.
 */
export default function ChauffeurDetailPage() {
  return (
    <Suspense fallback={null}>
      <ChauffeurDetailFromQuery />
    </Suspense>
  );
}
