"use client";

import { useState } from "react";
import {
  Check,
  Cog,
  FileText,
  Fuel,
  Hammer,
  Package,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { SaveSuccessOverlay } from "@/components/shared/SaveSuccessOverlay";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatCompactNumber, todayISO } from "@/src/lib/finance";
import { useAppSettings, useMotos } from "@/src/lib/hooks/useFleetData";
import { depensesRepo } from "@/src/lib/repositories";
import { syncNow } from "@/src/lib/sync";
import {
  DEPENSE_CATEGORIE_LABELS,
  type Depense,
  type DepenseCategorie,
  type Moto,
} from "@/src/lib/types";
import { depenseFormSchema } from "@/src/lib/validation";

const CATEGORIES: Array<{
  id: DepenseCategorie;
  label: string;
  icon: typeof Fuel;
}> = [
  { id: "carburant", label: DEPENSE_CATEGORIE_LABELS.carburant, icon: Fuel },
  { id: "entretien", label: DEPENSE_CATEGORIE_LABELS.entretien, icon: Wrench },
  { id: "reparation", label: DEPENSE_CATEGORIE_LABELS.reparation, icon: Hammer },
  { id: "pieces", label: DEPENSE_CATEGORIE_LABELS.pieces, icon: Cog },
  { id: "assurance", label: DEPENSE_CATEGORIE_LABELS.assurance, icon: ShieldCheck },
  { id: "taxes", label: DEPENSE_CATEGORIE_LABELS.taxes, icon: FileText },
  { id: "autre", label: DEPENSE_CATEGORIE_LABELS.autre, icon: Package },
];

function DepenseFormBody({
  motos,
  editingDepense,
  onSuccess,
  onCancel,
}: {
  motos: Moto[];
  editingDepense: Depense | null;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const settings = useAppSettings();

  const [motoId, setMotoId] = useState(
    () => editingDepense?.motoId ?? motos[0]?.id ?? ""
  );
  const [categorie, setCategorie] = useState<DepenseCategorie>(
    () => editingDepense?.categorie ?? "entretien"
  );
  const [montantStr, setMontantStr] = useState(() =>
    editingDepense ? String(editingDepense.montant) : ""
  );
  const [date, setDate] = useState(() => editingDepense?.date ?? todayISO());
  const [note, setNote] = useState(() => editingDepense?.note ?? "");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const montantNum = parseInt(montantStr.replace(/\D/g, "") || "0", 10);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = depenseFormSchema.safeParse({
      motoId,
      panneId: editingDepense?.panneId ?? null,
      categorie,
      montant: montantNum,
      date,
      note: note.trim() || null,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Données invalides.");
      return;
    }

    setSaving(true);
    try {
      if (editingDepense) {
        await depensesRepo.update(editingDepense.id, parsed.data);
      } else {
        await depensesRepo.create({
          ...parsed.data,
          panneId: parsed.data.panneId ?? null,
          note: parsed.data.note ?? null,
        });
      }
      toast.success("Dépense enregistrée");
      void syncNow();
      onSuccess();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erreur lors de l'enregistrement.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="dep-moto">Moto concernée</Label>
        <Select value={motoId} onValueChange={setMotoId}>
          <SelectTrigger id="dep-moto">
            <SelectValue placeholder="Choisir une moto" />
          </SelectTrigger>
          <SelectContent>
            {motos.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.plaque} · {m.marque} {m.modele}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label>Catégorie</Label>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = categorie === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategorie(cat.id)}
                className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-emerald-600 bg-emerald-600/10 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="dep-montant">Montant ({settings.currency})</Label>
          <Input
            id="dep-montant"
            inputMode="numeric"
            value={montantStr ? formatCompactNumber(montantNum) : ""}
            onChange={(e) => setMontantStr(e.target.value.replace(/\D/g, ""))}
            placeholder="15 000"
            className="font-mono text-lg font-semibold"
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="dep-date">Date</Label>
          <Input
            id="dep-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="dep-note">Note / Détails</Label>
        <Textarea
          id="dep-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ex. Vidange moteur + filtre à huile"
        />
      </div>

      {errorMsg && (
        <p
          role="alert"
          className="text-xs font-medium text-red-600 dark:text-red-400"
        >
          {errorMsg}
        </p>
      )}

      <div className="pt-2 flex flex-col sm:flex-row gap-2">
        <Button type="submit" size="lg" className="flex-1" disabled={saving}>
          <Check className="h-4 w-4" />
          <span>{saving ? "Enregistrement..." : "Enregistrer la dépense"}</span>
        </Button>
        <Button type="button" variant="outline" size="lg" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </form>
  );
}

export function DepenseFormSheet({
  open,
  onOpenChange,
  editingDepense = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingDepense?: Depense | null;
}) {
  const motos = useMotos();
  const [showSuccess, setShowSuccess] = useState(false);

  return (
    <>
      <SaveSuccessOverlay visible={showSuccess} label="Dépense enregistrée" />
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>
              {editingDepense ? "Modifier la dépense" : "Nouvelle dépense"}
            </SheetTitle>
            <SheetDescription>
              Saisissez une dépense liée à l&apos;exploitation ou l&apos;entretien d&apos;une moto.
            </SheetDescription>
          </SheetHeader>

          <SheetBody>
            {open && motos !== undefined && (
              motos.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Ajoutez d&apos;abord une moto avant de saisir une dépense.
                </p>
              ) : (
                <DepenseFormBody
                  key={editingDepense?.id ?? "new"}
                  motos={motos}
                  editingDepense={editingDepense}
                  onSuccess={() => {
                    setShowSuccess(true);
                    setTimeout(() => setShowSuccess(false), 750);
                    onOpenChange(false);
                  }}
                  onCancel={() => onOpenChange(false)}
                />
              )
            )}
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  );
}
