"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Pagination, usePagination } from "@/components/shared/Pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  formatCompactNumber,
  formatDateFR,
  formatFCFA,
  soldeFonds,
  todayISO,
} from "@/src/lib/finance";
import { fondsRepo } from "@/src/lib/repositories";
import { syncNow } from "@/src/lib/sync";
import {
  FONDS_TYPE_LABELS,
  type Chauffeur,
  type FondsMouvement,
  type FondsMouvementType,
} from "@/src/lib/types";
import { fondsFormSchema } from "@/src/lib/validation";

/** Fonds de fonctionnement : somme remise au chauffeur (ex. 20 000 pour acheter les commandes) et suivi du solde. */
export function FondsCard({
  chauffeur,
  mouvements,
  currency,
}: {
  chauffeur: Chauffeur;
  mouvements: FondsMouvement[];
  currency: string;
}) {
  const mine = useMemo(
    () => mouvements.filter((m) => m.chauffeurId === chauffeur.id),
    [mouvements, chauffeur.id]
  );
  const totals = useMemo(() => soldeFonds(chauffeur.id, mouvements), [chauffeur.id, mouvements]);
  const pager = usePagination(mine);

  const [type, setType] = useState<FondsMouvementType>("dotation");
  const [montantStr, setMontantStr] = useState("");
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<FondsMouvement | null>(null);

  const montant = parseInt(montantStr.replace(/\D/g, "") || "0", 10);

  const handleAdd = async () => {
    setErrorMsg(null);
    const parsed = fondsFormSchema.safeParse({
      chauffeurId: chauffeur.id,
      type,
      montant,
      date,
      note: note.trim() || null,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Vérifiez les champs.");
      return;
    }
    setSaving(true);
    try {
      await fondsRepo.create({
        chauffeurId: parsed.data.chauffeurId,
        type: parsed.data.type,
        montant: parsed.data.montant,
        date: parsed.data.date,
        note: parsed.data.note ?? null,
      });
      toast.success(`${FONDS_TYPE_LABELS[type]} enregistré`);
      setMontantStr("");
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

  const handleDelete = async () => {
    if (!toDelete) return;
    await fondsRepo.softDelete(toDelete.id);
    toast.success("Mouvement supprimé");
    void syncNow();
  };

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Fonds de fonctionnement</h3>
          <p className="text-xs text-slate-500">
            Somme remise au chauffeur pour acheter les commandes.
          </p>
        </div>
        <div className="text-right">
          <div className="text-[11px] text-slate-500">Solde chez le chauffeur</div>
          <div
            className={`font-mono text-lg font-bold ${
              totals.solde < 0 ? "text-red-600 dark:text-red-400" : ""
            }`}
          >
            {formatFCFA(totals.solde, currency)}
          </div>
        </div>
      </div>

      <div className="p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="fonds-type">Opération</Label>
            <Select value={type} onValueChange={(v) => setType(v as FondsMouvementType)}>
              <SelectTrigger id="fonds-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(FONDS_TYPE_LABELS) as FondsMouvementType[]).map((k) => (
                  <SelectItem key={k} value={k}>
                    {FONDS_TYPE_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fonds-montant">Montant ({currency})</Label>
            <Input
              id="fonds-montant"
              inputMode="numeric"
              value={montantStr ? formatCompactNumber(montant) : ""}
              onChange={(e) => setMontantStr(e.target.value.replace(/\D/g, ""))}
              placeholder="20 000"
              className="font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fonds-date">Date</Label>
            <Input
              id="fonds-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note (ex. commande client X)"
        />
        {errorMsg && (
          <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
            {errorMsg}
          </p>
        )}
        <Button type="button" disabled={saving} onClick={() => void handleAdd()}>
          <Plus className="h-4 w-4" />
          <span>{saving ? "Enregistrement..." : "Ajouter"}</span>
        </Button>
        <p className="text-[11px] text-slate-500">
          Remis : {formatFCFA(totals.remis, currency)} · Achats : {formatFCFA(totals.achats, currency)} ·
          Retours : {formatFCFA(totals.retours, currency)}
        </p>
      </div>

      <div className="border-t border-slate-100 dark:border-slate-800">
        {mine.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">Aucun mouvement enregistré.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {pager.pageItems.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
              >
                <div className="min-w-0">
                  <div className="font-medium">{FONDS_TYPE_LABELS[m.type]}</div>
                  <div className="text-xs text-slate-500">
                    {formatDateFR(m.date)}
                    {m.note ? ` · ${m.note}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`font-mono font-semibold ${
                      m.type === "dotation"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {m.type === "dotation" ? "+" : "-"}
                    {formatFCFA(m.montant, currency)}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label="Supprimer ce mouvement"
                    onClick={() => setToDelete(m)}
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
        open={toDelete !== null}
        onOpenChange={(o) => {
          if (!o) setToDelete(null);
        }}
        title="Supprimer ce mouvement ?"
        description="Le solde du fonds sera recalculé sans ce mouvement."
        confirmLabel="Supprimer"
        onConfirm={handleDelete}
      />
    </section>
  );
}
