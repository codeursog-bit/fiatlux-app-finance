"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { SaveSuccessOverlay } from "@/components/shared/SaveSuccessOverlay";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { formatCompactNumber } from "@/src/lib/finance";
import { useAppSettings } from "@/src/lib/hooks/useFleetData";
import { chauffeursRepo } from "@/src/lib/repositories";
import { syncNow } from "@/src/lib/sync";
import type { Chauffeur } from "@/src/lib/types";
import { chauffeurFormSchema } from "@/src/lib/validation";

function ChauffeurFormBody({
  editingChauffeur,
  onSuccess,
  onCancel,
}: {
  editingChauffeur: Chauffeur | null;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const settings = useAppSettings();

  const [nom, setNom] = useState(() => editingChauffeur?.nom ?? "");
  const [telephone, setTelephone] = useState(
    () => editingChauffeur?.telephone ?? "+242 "
  );
  const [pieceIdentite, setPieceIdentite] = useState(
    () => editingChauffeur?.pieceIdentite ?? ""
  );
  const [versementStr, setVersementStr] = useState(() =>
    editingChauffeur ? String(editingChauffeur.versementJournalier) : "12000"
  );
  const [actif, setActif] = useState(() => editingChauffeur?.actif ?? true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const versementNum = parseInt(versementStr.replace(/\D/g, "") || "0", 10);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = chauffeurFormSchema.safeParse({
      nom,
      telephone,
      pieceIdentite: pieceIdentite.trim() || null,
      versementJournalier: versementNum,
      actif,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Données invalides.");
      return;
    }

    setSaving(true);
    try {
      if (editingChauffeur) {
        await chauffeursRepo.update(editingChauffeur.id, {
          ...parsed.data,
          pieceIdentite: parsed.data.pieceIdentite ?? null,
        });
      } else {
        await chauffeursRepo.create({
          ...parsed.data,
          pieceIdentite: parsed.data.pieceIdentite ?? null,
        });
      }
      toast.success("Chauffeur enregistré");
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
        <Label htmlFor="chauffeur-nom">Nom complet</Label>
        <Input
          id="chauffeur-nom"
          value={nom}
          onChange={(e) => setNom(e.target.value)}
          placeholder="Ex. Jean-Paul Moukala"
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="chauffeur-tel">Téléphone (Congo +242)</Label>
        <Input
          id="chauffeur-tel"
          type="tel"
          value={telephone}
          onChange={(e) => setTelephone(e.target.value)}
          placeholder="+242 06 600 00 00"
          className="font-mono"
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="chauffeur-versement">
          Versement journalier attendu ({settings.currency})
        </Label>
        <Input
          id="chauffeur-versement"
          inputMode="numeric"
          value={versementStr ? formatCompactNumber(versementNum) : ""}
          onChange={(e) => setVersementStr(e.target.value.replace(/\D/g, ""))}
          placeholder="12 000"
          className="font-mono text-lg font-semibold"
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="chauffeur-id">
          Pièce d&apos;identité (optionnelle)
        </Label>
        <Input
          id="chauffeur-id"
          value={pieceIdentite}
          onChange={(e) => setPieceIdentite(e.target.value)}
          placeholder="Ex. CNI-2024-88412"
        />
      </div>

      <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3">
        <div>
          <div className="text-sm font-medium">Chauffeur actif</div>
          <div className="text-xs text-slate-500">
            Disponible pour être affecté à une moto
          </div>
        </div>
        <Switch checked={actif} onCheckedChange={setActif} />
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
          <span>
            {saving ? "Enregistrement..." : "Enregistrer le chauffeur"}
          </span>
        </Button>
        <Button type="button" variant="outline" size="lg" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </form>
  );
}

export function ChauffeurFormSheet({
  open,
  onOpenChange,
  editingChauffeur = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingChauffeur?: Chauffeur | null;
}) {
  const [showSuccess, setShowSuccess] = useState(false);

  return (
    <>
      <SaveSuccessOverlay visible={showSuccess} label="Chauffeur enregistré" />
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>
              {editingChauffeur ? editingChauffeur.nom : "Nouveau chauffeur"}
            </SheetTitle>
            <SheetDescription>
              Définissez les coordonnées et le versement journalier attendu.
            </SheetDescription>
          </SheetHeader>

          <SheetBody>
            {open && (
              <ChauffeurFormBody
                key={editingChauffeur?.id ?? "new"}
                editingChauffeur={editingChauffeur}
                onSuccess={() => {
                  setShowSuccess(true);
                  setTimeout(() => setShowSuccess(false), 750);
                  onOpenChange(false);
                }}
                onCancel={() => onOpenChange(false)}
              />
            )}
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  );
}
