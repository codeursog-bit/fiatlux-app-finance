"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, PlusCircle, Search } from "lucide-react";
import { toast } from "sonner";
import { SaveSuccessOverlay } from "@/components/shared/SaveSuccessOverlay";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  formatCompactNumber,
  formatFCFA,
  getActiveAffectationForMoto,
  getAffectationForChauffeurAt,
  todayISO,
} from "@/src/lib/finance";
import {
  useAffectations,
  useAppSettings,
  useChauffeurs,
  useMotos,
} from "@/src/lib/hooks/useFleetData";
import { recettesRepo } from "@/src/lib/repositories";
import { syncNow } from "@/src/lib/sync";
import type { Affectation, Chauffeur, Moto, Recette } from "@/src/lib/types";
import { recetteFormSchema } from "@/src/lib/validation";

interface QuickRecetteModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingRecette?: Recette | null;
  defaultMotoId?: string;
}

function getInitialFields(
  activeMotos: Moto[],
  chauffeurs: Chauffeur[],
  affectations: Affectation[],
  editingRecette: Recette | null,
  defaultMotoId?: string
) {
  if (editingRecette) {
    return {
      motoId: editingRecette.motoId,
      chauffeurId: editingRecette.chauffeurId,
      montantVerseStr: String(editingRecette.montantVerse),
      montantAttenduStr: String(editingRecette.montantAttendu),
      date: editingRecette.date,
      note: editingRecette.note ?? "",
    };
  }

  const initialMoto = defaultMotoId || activeMotos[0]?.id || "";
  if (!initialMoto) {
    return {
      motoId: "",
      chauffeurId: "",
      montantVerseStr: "",
      montantAttenduStr: "",
      date: todayISO(),
      note: "",
    };
  }

  // Sans affectation en cours, aucun chauffeur n'est présélectionné : on ne devine jamais.
  const activeAff = getActiveAffectationForMoto(initialMoto, affectations);
  const driver = activeAff
    ? chauffeurs.find((c) => c.id === activeAff.chauffeurId)
    : undefined;

  return {
    motoId: initialMoto,
    chauffeurId: driver?.id ?? "",
    montantVerseStr: driver ? String(driver.versementJournalier) : "",
    montantAttenduStr: driver ? String(driver.versementJournalier) : "",
    date: todayISO(),
    note: "",
  };
}

function QuickRecetteBody({
  activeMotos,
  chauffeurs,
  affectations,
  editingRecette,
  defaultMotoId,
  onSuccessToast,
  onClose,
}: {
  activeMotos: Moto[];
  chauffeurs: Chauffeur[];
  affectations: Affectation[];
  editingRecette: Recette | null;
  defaultMotoId?: string;
  onSuccessToast: () => void;
  onClose: () => void;
}) {
  const settings = useAppSettings();

  const initial = useMemo(
    () =>
      getInitialFields(
        activeMotos,
        chauffeurs,
        affectations,
        editingRecette,
        defaultMotoId
      ),
    [activeMotos, chauffeurs, affectations, editingRecette, defaultMotoId]
  );

  const [motoId, setMotoId] = useState(initial.motoId);
  const [chauffeurId, setChauffeurId] = useState(initial.chauffeurId);
  const [montantVerseStr, setMontantVerseStr] = useState(
    initial.montantVerseStr
  );
  const [montantAttenduStr, setMontantAttenduStr] = useState(
    initial.montantAttenduStr
  );
  const [date, setDate] = useState(initial.date);
  const [note, setNote] = useState(initial.note);
  const [duplicatePair, setDuplicatePair] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const applyMotoSelection = (selectedMotoId: string) => {
    setMotoId(selectedMotoId);
    const activeAff = getActiveAffectationForMoto(selectedMotoId, affectations);
    const driver = activeAff
      ? chauffeurs.find((c) => c.id === activeAff.chauffeurId)
      : undefined;
    if (driver) {
      setChauffeurId(driver.id);
      setMontantAttenduStr(String(driver.versementJournalier));
      if (!editingRecette) setMontantVerseStr(String(driver.versementJournalier));
    } else if (!editingRecette) {
      // Moto sans chauffeur affecté : on repart de zéro plutôt que de garder
      // le chauffeur et les montants de la moto précédente.
      setChauffeurId("");
      setMontantAttenduStr("");
      setMontantVerseStr("");
    }
  };

  const applyChauffeurSelection = (selectedId: string) => {
    setChauffeurId(selectedId);
    const driver = chauffeurs.find((c) => c.id === selectedId);
    // Un chauffeur = une moto : on retrouve la moto qu'il conduisait à cette date
    if (!editingRecette) {
      const aff = getAffectationForChauffeurAt(selectedId, date, affectations);
      if (aff && activeMotos.some((m) => m.id === aff.motoId)) setMotoId(aff.motoId);
    }
    if (driver && !editingRecette) {
      setMontantAttenduStr(String(driver.versementJournalier));
      if (!montantVerseStr) setMontantVerseStr(String(driver.versementJournalier));
    }
  };

  useEffect(() => {
    if (!motoId || !date) return;
    let active = true;
    const key = `${motoId}:${date}`;
    void recettesRepo
      .findDuplicates(motoId, date, editingRecette?.id)
      .then((dups) => {
        if (!active) return;
        setDuplicatePair(dups.length > 0 ? key : null);
      });
    return () => {
      active = false;
    };
  }, [motoId, date, editingRecette?.id]);

  const [query, setQuery] = useState("");
  const matches = useMemo(() => {
    const norm = (v: string) =>
      v
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[\s\-_.]/g, "");
    const q = norm(query);
    if (q.length < 2) return [];
    const rows = activeMotos.map((m) => {
      const aff = getActiveAffectationForMoto(m.id, affectations);
      const driver = aff ? chauffeurs.find((c) => c.id === aff.chauffeurId) : undefined;
      return { moto: m, driver };
    });
    return rows
      .filter(
        ({ moto, driver }) =>
          norm(moto.plaque).includes(q) ||
          norm(`${moto.marque}${moto.modele}`).includes(q) ||
          (driver ? norm(driver.nom).includes(q) : false)
      )
      .slice(0, 6);
  }, [query, activeMotos, affectations, chauffeurs]);

  const duplicateWarning = Boolean(motoId && date && duplicatePair === `${motoId}:${date}`);
  const montantVerseNum = parseInt(montantVerseStr.replace(/\D/g, "") || "0", 10);
  const montantAttenduNum = parseInt(
    montantAttenduStr.replace(/\D/g, "") || "0",
    10
  );
  const ecart = montantVerseNum - montantAttenduNum;

  const handleSave = async (keepOpenForNext: boolean) => {
    setErrorMsg(null);
    if (!chauffeurId) {
      setErrorMsg("Choisissez le chauffeur qui a versé.");
      return;
    }
    const parsed = recetteFormSchema.safeParse({
      motoId,
      chauffeurId,
      date,
      montantVerse: montantVerseNum,
      montantAttendu: montantAttenduNum,
      note: note.trim() || null,
    });

    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Vérifiez les champs saisis."
      );
      return;
    }

    setSaving(true);
    try {
      const cleanPayload = {
        motoId: parsed.data.motoId,
        chauffeurId: parsed.data.chauffeurId,
        date: parsed.data.date,
        montantVerse: parsed.data.montantVerse,
        montantAttendu: parsed.data.montantAttendu,
        note: parsed.data.note ?? null,
      };

      if (editingRecette) {
        await recettesRepo.update(editingRecette.id, cleanPayload);
        toast.success(
          `Recette modifiée : ${formatFCFA(
            cleanPayload.montantVerse,
            settings.currency
          )}`
        );
      } else {
        await recettesRepo.create(cleanPayload);
        toast.success(
          `Recette enregistrée : ${formatFCFA(
            cleanPayload.montantVerse,
            settings.currency
          )}`
        );
      }

      onSuccessToast();
      void syncNow();

      if (keepOpenForNext && !editingRecette) {
        const currentIndex = activeMotos.findIndex((m) => m.id === motoId);
        const nextMoto =
          activeMotos[(currentIndex + 1) % Math.max(1, activeMotos.length)];
        setNote("");
        setMontantVerseStr("");
        if (nextMoto && nextMoto.id !== motoId) {
          applyMotoSelection(nextMoto.id);
        }
      } else {
        onClose();
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Erreur lors de l'enregistrement.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (activeMotos.length === 0) {
    return (
      <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-600 dark:text-slate-300">
        Enregistrez d&apos;abord au moins une moto (dans le menu Motos) et un chauffeur pour saisir une recette.
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-4">
      {!editingRecette && (
        <div className="space-y-1.5">
          <Label htmlFor="recette-search">Rechercher (chauffeur, moto ou immatriculation)</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="recette-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ex. Mbemba, 295 PA 6, TVS"
              className="pl-9"
              autoComplete="off"
            />
          </div>
          {query.trim().length >= 2 && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {matches.length === 0 ? (
                <p className="px-3 py-2 text-xs text-slate-500">Aucun résultat.</p>
              ) : (
                matches.map(({ moto, driver }) => (
                  <button
                    key={moto.id}
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                    onClick={() => {
                      applyMotoSelection(moto.id);
                      setQuery("");
                    }}
                  >
                    <span className="font-medium">{driver?.nom ?? "Sans chauffeur"}</span>
                    <span className="font-mono text-xs text-slate-500">
                      {moto.plaque} · {moto.marque} {moto.modele}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="recette-moto">Moto</Label>
        <Select value={motoId} onValueChange={applyMotoSelection}>
          <SelectTrigger id="recette-moto">
            <SelectValue placeholder="Choisir une moto" />
          </SelectTrigger>
          <SelectContent>
            {activeMotos.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.plaque} · {m.marque} {m.modele}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="recette-chauffeur">Chauffeur</Label>
          <Select value={chauffeurId} onValueChange={applyChauffeurSelection}>
            <SelectTrigger id="recette-chauffeur">
              <SelectValue placeholder="Choisir un chauffeur" />
            </SelectTrigger>
            <SelectContent>
              {chauffeurs.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nom}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="recette-date">Date</Label>
          <Input
            id="recette-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>

      {duplicateWarning && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Une recette existe déjà pour cette moto à cette date. Vous pouvez tout de même enregistrer un versement complémentaire.
          </span>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="recette-verse">
          Montant versé ({settings.currency})
        </Label>
        <Input
          id="recette-verse"
          inputMode="numeric"
          value={montantVerseStr ? formatCompactNumber(montantVerseNum) : ""}
          onChange={(e) =>
            setMontantVerseStr(e.target.value.replace(/\D/g, ""))
          }
          placeholder="12 000"
          className="min-h-[56px] font-mono text-2xl font-bold tracking-tight"
          autoFocus
        />
      </div>

      <div className="grid grid-cols-2 gap-3 items-end">
        <div className="space-y-1.5">
          <Label htmlFor="recette-attendu">
            Montant attendu ({settings.currency})
          </Label>
          <Input
            id="recette-attendu"
            inputMode="numeric"
            value={
              montantAttenduStr ? formatCompactNumber(montantAttenduNum) : ""
            }
            onChange={(e) =>
              setMontantAttenduStr(e.target.value.replace(/\D/g, ""))
            }
            placeholder="12 000"
            className="font-mono font-medium"
          />
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 min-h-[44px] flex flex-col justify-center">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Écart calculé
          </span>
          <span
            className={`font-mono text-sm font-semibold ${
              ecart < 0
                ? "text-red-600 dark:text-red-400"
                : ecart > 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-slate-700 dark:text-slate-200"
            }`}
          >
            {ecart > 0
              ? `+${formatFCFA(ecart, settings.currency)}`
              : formatFCFA(ecart, settings.currency)}
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="recette-note">Note (optionnelle)</Label>
        <Textarea
          id="recette-note"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ex. Retard dû à la pluie, complément promis demain"
          className="min-h-[64px]"
        />
      </div>

      {errorMsg && (
        <p className="text-xs font-medium text-red-600 dark:text-red-400">
          {errorMsg}
        </p>
      )}

      <div className="flex flex-col gap-2 pt-2">
        <Button
          type="button"
          size="lg"
          className="w-full"
          disabled={saving}
          onClick={() => void handleSave(false)}
        >
          <Check className="h-4 w-4" />
          <span>
            {saving
              ? "Enregistrement..."
              : editingRecette
              ? "Mettre à jour"
              : "Enregistrer"}
          </span>
        </Button>

        {!editingRecette && activeMotos.length > 1 && (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={saving}
            onClick={() => void handleSave(true)}
          >
            <PlusCircle className="h-4 w-4" />
            <span>Enregistrer et ajouter une autre</span>
          </Button>
        )}
      </div>
    </div>
  );
}

export function QuickRecetteModal({
  open,
  onOpenChange,
  editingRecette = null,
  defaultMotoId,
}: QuickRecetteModalProps) {
  const rawMotos = useMotos();
  const rawChauffeurs = useChauffeurs();
  const rawAffectations = useAffectations();
  const [showSuccess, setShowSuccess] = useState(false);

  const activeMotos = useMemo(
    () => (rawMotos ?? []).filter((m) => m.statut !== "vendue"),
    [rawMotos]
  );

  const dataReady =
    rawMotos !== undefined &&
    rawChauffeurs !== undefined &&
    rawAffectations !== undefined;

  return (
    <>
      <SaveSuccessOverlay visible={showSuccess} label="Recette enregistrée" />
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md max-sm:inset-0 max-sm:top-0 max-sm:left-0 max-sm:translate-x-0 max-sm:translate-y-0 max-sm:w-full max-sm:max-w-full max-sm:max-h-dvh max-sm:rounded-none max-sm:border-0">
          <DialogHeader>
            <DialogTitle>
              {editingRecette ? "Modifier la recette" : "Ajouter une recette"}
            </DialogTitle>
            <DialogDescription>
              Saisie rapide du versement journalier. Fonctionne hors ligne.
            </DialogDescription>
          </DialogHeader>

          {open && dataReady && (
            <QuickRecetteBody
              key={`${editingRecette?.id ?? "new"}-${defaultMotoId ?? ""}`}
              activeMotos={activeMotos}
              chauffeurs={rawChauffeurs}
              affectations={rawAffectations}
              editingRecette={editingRecette}
              defaultMotoId={defaultMotoId}
              onSuccessToast={() => {
                setShowSuccess(true);
                setTimeout(() => setShowSuccess(false), 750);
              }}
              onClose={() => onOpenChange(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
