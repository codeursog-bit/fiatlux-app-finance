"use client";

import { useState } from "react";
import { Check } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
import { formatCompactNumber, todayISO } from "@/src/lib/finance";
import { useAppSettings, useMotos } from "@/src/lib/hooks/useFleetData";
import { pannesRepo } from "@/src/lib/repositories";
import { syncNow } from "@/src/lib/sync";
import {
  PANNE_STATUT_LABELS,
  type Moto,
  type Panne,
  type PanneStatut,
} from "@/src/lib/types";
import { panneFormSchema } from "@/src/lib/validation";

function PanneFormBody({
  motos,
  editingPanne,
  onSuccess,
  onCancel,
}: {
  motos: Moto[];
  editingPanne: Panne | null;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const settings = useAppSettings();

  const [motoId, setMotoId] = useState(
    () =>
      editingPanne?.motoId ??
      motos.find((m) => m.statut !== "vendue")?.id ??
      motos[0]?.id ??
      ""
  );
  const [dateDebut, setDateDebut] = useState(
    () => editingPanne?.dateDebut ?? todayISO()
  );
  const [dateFin, setDateFin] = useState(() => editingPanne?.dateFin ?? "");
  const [description, setDescription] = useState(
    () => editingPanne?.description ?? ""
  );
  const [coutEstimeStr, setCoutEstimeStr] = useState(() =>
    editingPanne ? String(editingPanne.coutEstime) : ""
  );
  const [coutReelStr, setCoutReelStr] = useState(() =>
    editingPanne?.coutReel != null ? String(editingPanne.coutReel) : ""
  );
  const [statut, setStatut] = useState<PanneStatut>(
    () => editingPanne?.statut ?? "ouverte"
  );
  const [autoUpdateMoto, setAutoUpdateMoto] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const coutEstimeNum = parseInt(coutEstimeStr.replace(/\D/g, "") || "0", 10);
  const coutReelNum = coutReelStr
    ? parseInt(coutReelStr.replace(/\D/g, "") || "0", 10)
    : null;

  const handleStatutSelect = (next: PanneStatut) => {
    setStatut(next);
    if (next === "resolue" && !dateFin) {
      setDateFin(todayISO());
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = panneFormSchema.safeParse({
      motoId,
      dateDebut,
      dateFin: statut === "resolue" ? dateFin || todayISO() : dateFin || null,
      description,
      coutEstime: coutEstimeNum,
      coutReel: coutReelNum,
      statut,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Données invalides.");
      return;
    }

    setSaving(true);
    try {
      if (editingPanne) {
        await pannesRepo.update(
          editingPanne.id,
          {
            dateDebut: parsed.data.dateDebut,
            dateFin: parsed.data.dateFin ?? null,
            description: parsed.data.description,
            coutEstime: parsed.data.coutEstime,
            coutReel: parsed.data.coutReel ?? null,
            statut: parsed.data.statut,
          },
          { setMotoEnService: parsed.data.statut === "resolue" && autoUpdateMoto }
        );
      } else {
        await pannesRepo.create(
          {
            motoId: parsed.data.motoId,
            dateDebut: parsed.data.dateDebut,
            dateFin: parsed.data.dateFin ?? null,
            description: parsed.data.description,
            coutEstime: parsed.data.coutEstime,
            coutReel: parsed.data.coutReel ?? null,
            statut: parsed.data.statut,
          },
          { setMotoEnPanne: autoUpdateMoto }
        );
      }
      toast.success(
        parsed.data.statut === "resolue"
          ? "Panne résolue et enregistrée"
          : "Panne enregistrée"
      );
      void syncNow();
      onSuccess();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Impossible d'enregistrer la panne.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="panne-moto">Moto</Label>
        <Select
          value={motoId}
          onValueChange={setMotoId}
          disabled={Boolean(editingPanne)}
        >
          <SelectTrigger id="panne-moto">
            <SelectValue placeholder="Choisir une moto" />
          </SelectTrigger>
          <SelectContent>
            {motos
              .filter((m) => m.statut !== "vendue")
              .map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.plaque} · {m.marque} {m.modele}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="panne-statut">Statut de la panne</Label>
        <Select
          value={statut}
          onValueChange={(v) => handleStatutSelect(v as PanneStatut)}
        >
          <SelectTrigger id="panne-statut">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(PANNE_STATUT_LABELS) as PanneStatut[]).map((k) => (
              <SelectItem key={k} value={k}>
                {PANNE_STATUT_LABELS[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="panne-debut">Date de début</Label>
          <Input
            id="panne-debut"
            type="date"
            value={dateDebut}
            onChange={(e) => setDateDebut(e.target.value)}
            required
          />
        </div>
        {(statut === "resolue" || dateFin) && (
          <div className="space-y-1.5">
            <Label htmlFor="panne-fin">Date de résolution</Label>
            <Input
              id="panne-fin"
              type="date"
              value={dateFin}
              onChange={(e) => setDateFin(e.target.value)}
            />
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="panne-desc">Description de la panne</Label>
        <Textarea
          id="panne-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Ex. Embrayage cassé, moteur cale au ralenti"
          required
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="panne-estime">
            Coût estimé ({settings.currency})
          </Label>
          <Input
            id="panne-estime"
            inputMode="numeric"
            value={coutEstimeStr ? formatCompactNumber(coutEstimeNum) : ""}
            onChange={(e) =>
              setCoutEstimeStr(e.target.value.replace(/\D/g, ""))
            }
            placeholder="25 000"
            className="font-mono"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="panne-reel">Coût réel ({settings.currency})</Label>
          <Input
            id="panne-reel"
            inputMode="numeric"
            value={
              coutReelStr && coutReelNum !== null
                ? formatCompactNumber(coutReelNum)
                : ""
            }
            onChange={(e) => setCoutReelStr(e.target.value.replace(/\D/g, ""))}
            placeholder="Optionnel"
            className="font-mono font-semibold"
          />
        </div>
      </div>

      {coutReelNum !== null && coutReelNum > 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Le coût réel crée ou met à jour automatiquement la dépense de réparation liée à cette panne.
        </p>
      )}

      {(!editingPanne && statut !== "resolue") ||
      (editingPanne && statut === "resolue") ? (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3 gap-3">
          <div>
            <div className="text-sm font-medium">
              {statut === "resolue"
                ? "Repasser la moto en service"
                : "Passer la moto au statut En panne"}
            </div>
            <div className="text-xs text-slate-500">
              {statut === "resolue"
                ? "S'il n'y a plus d'autre panne ouverte sur cette moto"
                : "Met à jour le statut de la moto automatiquement"}
            </div>
          </div>
          <Switch
            checked={autoUpdateMoto}
            onCheckedChange={setAutoUpdateMoto}
          />
        </div>
      ) : null}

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
          <span>{saving ? "Enregistrement..." : "Enregistrer"}</span>
        </Button>
        <Button type="button" variant="outline" size="lg" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </form>
  );
}

export function PanneFormSheet({
  open,
  onOpenChange,
  editingPanne = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingPanne?: Panne | null;
}) {
  const motos = useMotos();
  const [showSuccess, setShowSuccess] = useState(false);

  return (
    <>
      <SaveSuccessOverlay visible={showSuccess} label="Panne enregistrée" />
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>
              {editingPanne ? "Mettre à jour la panne" : "Déclarer une panne"}
            </SheetTitle>
            <SheetDescription>
              Suivez l&apos;immobilisation, le statut de réparation et le coût réel.
            </SheetDescription>
          </SheetHeader>

          <SheetBody>
            {open && motos !== undefined && (
              motos.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Ajoutez d&apos;abord une moto avant de déclarer une panne.
                </p>
              ) : (
                <PanneFormBody
                  key={editingPanne?.id ?? "new"}
                  motos={motos}
                  editingPanne={editingPanne}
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
