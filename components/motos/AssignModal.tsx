"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
import { toast } from "sonner";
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
import {
  getActiveAffectationForChauffeur,
  getActiveAffectationForMoto,
  todayISO,
} from "@/src/lib/finance";
import {
  useAffectations,
  useChauffeurs,
  useMotos,
} from "@/src/lib/hooks/useFleetData";
import { affectationsRepo } from "@/src/lib/repositories";
import { syncNow } from "@/src/lib/sync";
import type { Affectation, Chauffeur, Moto } from "@/src/lib/types";

function AssignModalBody({
  motos,
  chauffeurs,
  affectations,
  fixedMotoId,
  fixedChauffeurId,
  onClose,
}: {
  motos: Moto[];
  chauffeurs: Chauffeur[];
  affectations: Affectation[];
  fixedMotoId?: string;
  fixedChauffeurId?: string;
  onClose: () => void;
}) {
  const availableMotos = useMemo(
    () => motos.filter((m) => m.statut !== "vendue"),
    [motos]
  );
  const activeDrivers = useMemo(
    () => chauffeurs.filter((c) => c.actif),
    [chauffeurs]
  );

  const [motoId, setMotoId] = useState(
    () => fixedMotoId ?? availableMotos[0]?.id ?? ""
  );
  const [chauffeurId, setChauffeurId] = useState(
    () => fixedChauffeurId ?? activeDrivers[0]?.id ?? ""
  );
  const [dateDebut, setDateDebut] = useState(() => todayISO());
  const [saving, setSaving] = useState(false);

  const conflictMessage = useMemo(() => {
    const messages: string[] = [];
    if (motoId) {
      const activeMotoAff = getActiveAffectationForMoto(motoId, affectations);
      if (activeMotoAff && activeMotoAff.chauffeurId !== chauffeurId) {
        const prevDriver = chauffeurs.find(
          (c) => c.id === activeMotoAff.chauffeurId
        );
        messages.push(
          `Cette moto est actuellement conduite par ${prevDriver?.nom ?? "un autre chauffeur"}.`
        );
      }
    }
    if (chauffeurId) {
      const activeDriverAff = getActiveAffectationForChauffeur(
        chauffeurId,
        affectations
      );
      if (activeDriverAff && activeDriverAff.motoId !== motoId) {
        const prevMoto = motos.find((m) => m.id === activeDriverAff.motoId);
        messages.push(
          `Ce chauffeur conduit actuellement la moto ${prevMoto?.plaque ?? "existante"}.`
        );
      }
    }
    if (messages.length === 0) return null;
    return `${messages.join(" ")} L'affectation précédente sera clôturée automatiquement à la date de début.`;
  }, [motoId, chauffeurId, affectations, chauffeurs, motos]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motoId || !chauffeurId) {
      toast.error("Sélectionnez une moto et un chauffeur.");
      return;
    }
    setSaving(true);
    try {
      await affectationsRepo.assign({ motoId, chauffeurId, dateDebut });
      toast.success("Affectation enregistrée");
      void syncNow();
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossible d'affecter la moto."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleAssign} className="mt-4 space-y-4">
      {!fixedMotoId && (
        <div className="space-y-1.5">
          <Label htmlFor="assign-moto">Moto</Label>
          <Select value={motoId} onValueChange={setMotoId}>
            <SelectTrigger id="assign-moto">
              <SelectValue placeholder="Choisir une moto" />
            </SelectTrigger>
            <SelectContent>
              {availableMotos.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.plaque} · {m.marque} {m.modele}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {!fixedChauffeurId && (
        <div className="space-y-1.5">
          <Label htmlFor="assign-chauffeur">Chauffeur</Label>
          <Select value={chauffeurId} onValueChange={setChauffeurId}>
            <SelectTrigger id="assign-chauffeur">
              <SelectValue placeholder="Choisir un chauffeur" />
            </SelectTrigger>
            <SelectContent>
              {activeDrivers.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nom} ({c.telephone})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="assign-date">Date de prise en main</Label>
        <Input
          id="assign-date"
          type="date"
          value={dateDebut}
          onChange={(e) => setDateDebut(e.target.value)}
          required
        />
      </div>

      {conflictMessage && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{conflictMessage}</span>
        </div>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Annuler
        </Button>
        <Button type="submit" disabled={saving || !motoId || !chauffeurId}>
          <Check className="h-4 w-4" />
          <span>{saving ? "Affectation..." : "Valider l'affectation"}</span>
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AssignModal({
  open,
  onOpenChange,
  fixedMotoId,
  fixedChauffeurId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fixedMotoId?: string;
  fixedChauffeurId?: string;
}) {
  const motos = useMotos();
  const chauffeurs = useChauffeurs();
  const affectations = useAffectations();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Affecter une moto à un chauffeur</DialogTitle>
          <DialogDescription>
            Une moto ne peut avoir qu&apos;un seul chauffeur actif à la fois.
          </DialogDescription>
        </DialogHeader>

        {open &&
          motos !== undefined &&
          chauffeurs !== undefined &&
          affectations !== undefined && (
            <AssignModalBody
              key={`${fixedMotoId ?? ""}-${fixedChauffeurId ?? ""}`}
              motos={motos}
              chauffeurs={chauffeurs}
              affectations={affectations}
              fixedMotoId={fixedMotoId}
              fixedChauffeurId={fixedChauffeurId}
              onClose={() => onOpenChange(false)}
            />
          )}
      </DialogContent>
    </Dialog>
  );
}
