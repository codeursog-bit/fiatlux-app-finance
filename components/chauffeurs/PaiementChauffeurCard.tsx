"use client";

import { useMemo, useState } from "react";
import { BadgeCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Pagination, usePagination } from "@/components/shared/Pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  formatCompactNumber,
  formatDateFR,
  formatFCFA,
  recetteDuMois,
  todayISO,
} from "@/src/lib/finance";
import { paiementsRepo } from "@/src/lib/repositories";
import { syncNow } from "@/src/lib/sync";
import type { Chauffeur, PaiementChauffeur, Recette } from "@/src/lib/types";
import { paiementFormSchema } from "@/src/lib/validation";

function moisLabel(mois: string): string {
  const [y, m] = mois.split("-").map(Number);
  const label = new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/**
 * Paiement du chauffeur : l'administrateur saisit le pourcentage convenu, le montant est calculé
 * sur la recette du mois puis figé à l'enregistrement.
 */
export function PaiementChauffeurCard({
  chauffeur,
  recettes,
  paiements,
  currency,
}: {
  chauffeur: Chauffeur;
  recettes: Recette[];
  paiements: PaiementChauffeur[];
  currency: string;
}) {
  const mine = useMemo(
    () => paiements.filter((p) => p.chauffeurId === chauffeur.id),
    [paiements, chauffeur.id]
  );

  const [mois, setMois] = useState(todayISO().slice(0, 7));
  const [pctStr, setPctStr] = useState(() =>
    mine[0] ? String(mine[0].pourcentage) : ""
  );
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toCancel, setToCancel] = useState<PaiementChauffeur | null>(null);

  const base = useMemo(
    () => recetteDuMois(chauffeur.id, mois, recettes),
    [chauffeur.id, mois, recettes]
  );
  const pct = parseInt(pctStr.replace(/\D/g, "") || "0", 10);
  const montant = Math.round((base * pct) / 100);
  const dejaPaye = mine.filter((p) => p.mois === mois);

  const pager = usePagination(mine);

  const handlePay = async () => {
    setErrorMsg(null);
    const parsed = paiementFormSchema.safeParse({
      chauffeurId: chauffeur.id,
      mois,
      baseRecette: base,
      pourcentage: pct,
      datePaiement: date,
      note: note.trim() || null,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Vérifiez les champs.");
      return;
    }
    setSaving(true);
    try {
      await paiementsRepo.create({
        chauffeurId: parsed.data.chauffeurId,
        mois: parsed.data.mois,
        baseRecette: parsed.data.baseRecette,
        pourcentage: parsed.data.pourcentage,
        datePaiement: parsed.data.datePaiement,
        note: parsed.data.note ?? null,
      });
      toast.success(`Paiement enregistré : ${formatFCFA(montant, currency)}`);
      setNote("");
      void syncNow();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Enregistrement impossible.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async () => {
    if (!toCancel) return;
    await paiementsRepo.softDelete(toCancel.id);
    toast.success("Paiement annulé");
    void syncNow();
  };

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
        <h3 className="text-base font-semibold">Payer le chauffeur</h3>
        <p className="text-xs text-slate-500">
          Part du chauffeur = pourcentage convenu × recette du mois.
        </p>
      </div>

      <div className="p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="pay-mois">Mois</Label>
            <Input
              id="pay-mois"
              type="month"
              value={mois}
              onChange={(e) => setMois(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-pct">Pourcentage (%)</Label>
            <Input
              id="pay-pct"
              inputMode="numeric"
              value={pctStr}
              onChange={(e) => setPctStr(e.target.value.replace(/\D/g, "").slice(0, 3))}
              placeholder="30"
              className="font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-date">Date du paiement</Label>
            <Input
              id="pay-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-slate-50 dark:bg-slate-950 px-3 py-2">
            <div className="text-[11px] text-slate-500">Recette de {moisLabel(mois)}</div>
            <div className="font-mono font-bold">{formatFCFA(base, currency)}</div>
          </div>
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2">
            <div className="text-[11px] text-slate-500">Montant à verser ({pct || 0} %)</div>
            <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
              {formatFCFA(montant, currency)}
            </div>
          </div>
        </div>

        {dejaPaye.length > 0 && (
          <p className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            Ce mois a déjà {dejaPaye.length} paiement{dejaPaye.length > 1 ? "s" : ""} enregistré
            {dejaPaye.length > 1 ? "s" : ""} (
            {formatFCFA(
              dejaPaye.reduce((s, p) => s + p.montant, 0),
              currency
            )}
            ). Vérifiez avant d&apos;en ajouter un autre.
          </p>
        )}

        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note (optionnelle)"
        />

        {errorMsg && (
          <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
            {errorMsg}
          </p>
        )}

        <Button
          type="button"
          className="w-full"
          disabled={saving || base <= 0 || pct <= 0}
          onClick={() => void handlePay()}
        >
          <BadgeCheck className="h-4 w-4" />
          <span>
            {saving ? "Enregistrement..." : `Marquer payé · ${formatCompactNumber(montant)} ${currency}`}
          </span>
        </Button>
        {base <= 0 && (
          <p className="text-xs text-slate-500">
            Aucune recette enregistrée pour ce chauffeur sur ce mois.
          </p>
        )}
      </div>

      <div className="border-t border-slate-100 dark:border-slate-800">
        <div className="px-5 py-3 text-sm font-semibold">
          Paiements effectués ({mine.length})
        </div>
        {mine.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-slate-500">Aucun paiement enregistré.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {pager.pageItems.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
              >
                <div className="min-w-0">
                  <div className="font-medium">
                    {moisLabel(p.mois)} · {p.pourcentage} %
                  </div>
                  <div className="text-xs text-slate-500">
                    Payé le {formatDateFR(p.datePaiement)} · sur{" "}
                    {formatFCFA(p.baseRecette, currency)}
                    {p.note ? ` · ${p.note}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold">
                    {formatFCFA(p.montant, currency)}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label="Annuler ce paiement"
                    onClick={() => setToCancel(p)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
        <Pagination
          page={pager.page}
          pageCount={pager.pageCount}
          total={pager.total}
          onPageChange={pager.setPage}
        />
      </div>

      <ConfirmDialog
        open={toCancel !== null}
        onOpenChange={(o) => {
          if (!o) setToCancel(null);
        }}
        title="Annuler ce paiement ?"
        description="Le paiement sera retiré de l'historique du chauffeur."
        confirmLabel="Annuler le paiement"
        onConfirm={handleCancel}
      />
    </section>
  );
}
