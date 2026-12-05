"use client";

import { useState } from "react";
import { Check, ImagePlus, Trash2 } from "lucide-react";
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
import { useAppSettings } from "@/src/lib/hooks/useFleetData";
import { compressImageFile } from "@/src/lib/image-compress";
import { motosRepo } from "@/src/lib/repositories";
import { syncNow } from "@/src/lib/sync";
import {
  MOTO_EXTRA_DEFAULTS,
  MOTO_STATUT_LABELS,
  type Moto,
  type MotoStatut,
} from "@/src/lib/types";
import { motoFormSchema } from "@/src/lib/validation";


type ExtraKey = Exclude<keyof typeof MOTO_EXTRA_DEFAULTS, never>;
interface ExtraFieldCfg {
  key: ExtraKey;
  label: string;
  placeholder?: string;
  kind?: "text" | "int" | "date";
  mono?: boolean;
}

const EXTRA_SECTIONS: Array<{ title: string; fields: ExtraFieldCfg[] }> = [
  {
    title: "Fiche technique",
    fields: [
      { key: "chassis", label: "N° de châssis", placeholder: "MKZB3A1H2TJ037387", mono: true },
      { key: "numeroMoteur", label: "N° de moteur", placeholder: "0H2ETJ573362", mono: true },
      { key: "cylindree", label: "Moteur (cylindrée)", placeholder: "110 CC" },
      { key: "couleur", label: "Couleur", placeholder: "Noire" },
      { key: "anneeMiseEnCirculation", label: "Année de 1re mise en circulation", placeholder: "2026", kind: "int" },
      { key: "genre", label: "Genre", placeholder: "Léger" },
      { key: "carrosserie", label: "Carrosserie / type", placeholder: "Motocycles" },
      { key: "sourceEnergie", label: "Source d'énergie", placeholder: "Essence" },
      { key: "puissanceAdmin", label: "Puissance administrative", placeholder: "01 CV" },
      { key: "placesAssises", label: "Places assises", placeholder: "2", kind: "int" },
      { key: "poidsVide", label: "Poids à vide", placeholder: "kg" },
      { key: "poidsChargeAutorise", label: "Poids autorisé en charge", placeholder: "kg" },
      { key: "chargeUtile", label: "Charge utile", placeholder: "kg" },
    ],
  },
  {
    title: "Propriétaire et récépissé",
    fields: [
      { key: "proprietaireNom", label: "Nom du propriétaire" },
      { key: "proprietaireProfession", label: "Profession" },
      { key: "proprietaireTelephone", label: "Téléphone" },
      { key: "proprietaireAdresse", label: "Adresse" },
      { key: "immatProvisoire", label: "Immatriculation provisoire" },
      { key: "precedenteImmat", label: "Précédente immatriculation" },
      { key: "recepisseDate", label: "Récépissé fait le", kind: "date" },
      { key: "recepisseValiditeJusqu", label: "Récépissé valable jusqu'au", kind: "date" },
    ],
  },
  {
    title: "Facture d'achat",
    fields: [
      { key: "factureNumero", label: "N° de facture", placeholder: "6E-SH-06-000103", mono: true },
      { key: "factureDate", label: "Date de la facture", kind: "date" },
      { key: "vendeur", label: "Vendeur", placeholder: "TVS Shop-PNR-2W/3W" },
      { key: "modePaiementAchat", label: "Mode de paiement", placeholder: "Cash" },
    ],
  },
];

function initialExtras(moto: Moto | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const section of EXTRA_SECTIONS) {
    for (const f of section.fields) {
      const v = moto?.[f.key];
      out[f.key] = v == null ? "" : String(v);
    }
  }
  return out;
}

function extrasPayload(x: Record<string, string>) {
  const out: Record<string, string | number | null> = {};
  for (const section of EXTRA_SECTIONS) {
    for (const f of section.fields) {
      const raw = (x[f.key] ?? "").trim();
      if (!raw) out[f.key] = null;
      else if (f.kind === "int") out[f.key] = Number.parseInt(raw.replace(/\D/g, ""), 10);
      else out[f.key] = raw;
    }
  }
  return out;
}

function MotoFormBody({
  editingMoto,
  onSuccess,
  onCancel,
}: {
  editingMoto: Moto | null;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const settings = useAppSettings();

  const [plaque, setPlaque] = useState(() => editingMoto?.plaque ?? "");
  const [marque, setMarque] = useState(() => editingMoto?.marque ?? "");
  const [modele, setModele] = useState(() => editingMoto?.modele ?? "");
  const [dateAchat, setDateAchat] = useState(
    () => editingMoto?.dateAchat ?? todayISO()
  );
  const [prixAchatStr, setPrixAchatStr] = useState(() =>
    editingMoto ? String(editingMoto.prixAchat) : ""
  );
  const [statut, setStatut] = useState<MotoStatut>(
    () => editingMoto?.statut ?? "en_service"
  );
  const [prixVenteStr, setPrixVenteStr] = useState(() =>
    editingMoto?.prixVente != null ? String(editingMoto.prixVente) : ""
  );
  const [photo, setPhoto] = useState<string | null>(
    () => editingMoto?.photo ?? null
  );
  const [notes, setNotes] = useState(() => editingMoto?.notes ?? "");
  const [extras, setExtras] = useState<Record<string, string>>(() =>
    initialExtras(editingMoto)
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const prixAchatNum = parseInt(prixAchatStr.replace(/\D/g, "") || "0", 10);
  const prixVenteNum = prixVenteStr
    ? parseInt(prixVenteStr.replace(/\D/g, "") || "0", 10)
    : null;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhoto(compressed);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Erreur de lecture de l'image."
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = motoFormSchema.safeParse({
      plaque,
      marque,
      modele,
      dateAchat,
      prixAchat: prixAchatNum,
      statut,
      prixVente: statut === "vendue" ? prixVenteNum : null,
      photo,
      notes: notes.trim() || null,
      ...extrasPayload(extras),
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Vérifiez vos saisies.");
      return;
    }

    setSaving(true);
    try {
      if (editingMoto) {
        await motosRepo.update(editingMoto.id, {
          ...parsed.data,
          prixVente: parsed.data.prixVente ?? null,
          photo: parsed.data.photo ?? null,
          notes: parsed.data.notes ?? null,
        });
      } else {
        await motosRepo.create({
          ...parsed.data,
          prixVente: parsed.data.prixVente ?? null,
          photo: parsed.data.photo ?? null,
          notes: parsed.data.notes ?? null,
        });
      }
      toast.success("Moto enregistrée");
      void syncNow();
      onSuccess();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Impossible d'enregistrer la moto.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="moto-plaque">Plaque d&apos;immatriculation</Label>
        <Input
          id="moto-plaque"
          value={plaque}
          onChange={(e) => setPlaque(e.target.value.toUpperCase())}
          placeholder="Ex. BZ-412-KM"
          className="font-mono uppercase"
          required
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="moto-marque">Marque</Label>
          <Input
            id="moto-marque"
            value={marque}
            onChange={(e) => setMarque(e.target.value)}
            placeholder="Ex. Bajaj, TVS, Haojue"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="moto-modele">Modèle</Label>
          <Input
            id="moto-modele"
            value={modele}
            onChange={(e) => setModele(e.target.value)}
            placeholder="Ex. Boxer BM 150"
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="moto-date">Date d&apos;achat</Label>
          <Input
            id="moto-date"
            type="date"
            value={dateAchat}
            onChange={(e) => setDateAchat(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="moto-prix">
            Prix d&apos;achat ({settings.currency})
          </Label>
          <Input
            id="moto-prix"
            inputMode="numeric"
            value={prixAchatStr ? formatCompactNumber(prixAchatNum) : ""}
            onChange={(e) =>
              setPrixAchatStr(e.target.value.replace(/\D/g, ""))
            }
            placeholder="650 000"
            className="font-mono font-semibold"
            required
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="moto-statut">Statut actuel</Label>
        <Select
          value={statut}
          onValueChange={(v) => setStatut(v as MotoStatut)}
        >
          <SelectTrigger id="moto-statut">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(MOTO_STATUT_LABELS) as MotoStatut[]).map((key) => (
              <SelectItem key={key} value={key}>
                {MOTO_STATUT_LABELS[key]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {statut === "vendue" && (
        <div className="space-y-1.5">
          <Label htmlFor="moto-prix-vente">
            Prix de vente ({settings.currency})
          </Label>
          <Input
            id="moto-prix-vente"
            inputMode="numeric"
            value={
              prixVenteStr && prixVenteNum !== null
                ? formatCompactNumber(prixVenteNum)
                : ""
            }
            onChange={(e) =>
              setPrixVenteStr(e.target.value.replace(/\D/g, ""))
            }
            placeholder="350 000"
            className="font-mono"
          />
        </div>
      )}

      {EXTRA_SECTIONS.map((section, idx) => (
        <details
          key={section.title}
          open={idx === 0 && Boolean(editingMoto)}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 px-3 py-2"
        >
          <summary className="cursor-pointer select-none py-1.5 text-sm font-semibold">
            {section.title}
          </summary>
          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3 pb-2">
            {section.fields.map((f) => (
              <div key={f.key} className="space-y-1.5">
                <Label htmlFor={`moto-${f.key}`}>{f.label}</Label>
                <Input
                  id={`moto-${f.key}`}
                  type={f.kind === "date" ? "date" : "text"}
                  inputMode={f.kind === "int" ? "numeric" : undefined}
                  value={extras[f.key] ?? ""}
                  onChange={(e) =>
                    setExtras((prev) => ({ ...prev, [f.key]: e.target.value }))
                  }
                  placeholder={f.placeholder}
                  className={f.mono ? "font-mono uppercase" : undefined}
                />
              </div>
            ))}
          </div>
        </details>
      ))}

      <div className="space-y-1.5">
        <Label>Photo (optionnelle)</Label>
        {photo ? (
          <div className="relative rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-slate-950">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo}
              alt={`Aperçu ${plaque || "moto"}`}
              referrerPolicy="no-referrer"
              className="h-44 w-full object-cover"
            />
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="absolute right-2 bottom-2"
              onClick={() => setPhoto(null)}
            >
              <Trash2 className="h-4 w-4" />
              <span>Retirer</span>
            </Button>
          </div>
        ) : (
          <label className="flex min-h-[88px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 px-4 py-4 text-center hover:border-emerald-500 transition-colors">
            <ImagePlus className="h-5 w-5 text-slate-500" />
            <span className="mt-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              Choisir ou prendre une photo (compressée automatiquement)
            </span>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={handlePhotoChange}
            />
          </label>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="moto-notes">Notes (optionnelles)</Label>
        <Textarea
          id="moto-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Secteur d'activité, remarques mécaniques..."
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
          <span>{saving ? "Enregistrement..." : "Enregistrer la moto"}</span>
        </Button>
        <Button type="button" variant="outline" size="lg" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </form>
  );
}

export function MotoFormSheet({
  open,
  onOpenChange,
  editingMoto = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingMoto?: Moto | null;
}) {
  const [showSuccess, setShowSuccess] = useState(false);

  return (
    <>
      <SaveSuccessOverlay visible={showSuccess} label="Moto enregistrée" />
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>
              {editingMoto ? `Modifier ${editingMoto.plaque}` : "Nouvelle moto"}
            </SheetTitle>
            <SheetDescription>
              Informations de la moto : achat, fiche technique, propriétaire, facture.
            </SheetDescription>
          </SheetHeader>

          <SheetBody>
            {open && (
              <MotoFormBody
                key={editingMoto?.id ?? "new"}
                editingMoto={editingMoto}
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
