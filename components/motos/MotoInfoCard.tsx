"use client";

import { Edit3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateFR, formatFCFA } from "@/src/lib/finance";
import type { Moto } from "@/src/lib/types";

type Row = [label: string, value: string | number | null | undefined];

function sections(moto: Moto, currency: string): Array<{ title: string; rows: Row[] }> {
  return [
    {
      title: "Fiche technique",
      rows: [
        ["N° d'immatriculation", moto.plaque],
        ["Marque / modèle", `${moto.marque} ${moto.modele}`],
        ["N° de châssis", moto.chassis],
        ["N° de moteur", moto.numeroMoteur],
        ["Cylindrée", moto.cylindree],
        ["Couleur", moto.couleur],
        ["1re mise en circulation", moto.anneeMiseEnCirculation],
        ["Genre", moto.genre],
        ["Carrosserie / type", moto.carrosserie],
        ["Source d'énergie", moto.sourceEnergie],
        ["Puissance administrative", moto.puissanceAdmin],
        ["Places assises", moto.placesAssises],
        ["Poids à vide", moto.poidsVide],
        ["Poids autorisé en charge", moto.poidsChargeAutorise],
        ["Charge utile", moto.chargeUtile],
      ],
    },
    {
      title: "Propriétaire et récépissé",
      rows: [
        ["Propriétaire", moto.proprietaireNom],
        ["Profession", moto.proprietaireProfession],
        ["Téléphone", moto.proprietaireTelephone],
        ["Adresse", moto.proprietaireAdresse],
        ["Immatriculation provisoire", moto.immatProvisoire],
        ["Précédente immatriculation", moto.precedenteImmat],
        ["Récépissé fait le", moto.recepisseDate ? formatDateFR(moto.recepisseDate) : null],
        [
          "Récépissé valable jusqu'au",
          moto.recepisseValiditeJusqu ? formatDateFR(moto.recepisseValiditeJusqu) : null,
        ],
      ],
    },
    {
      title: "Achat",
      rows: [
        ["Date d'achat", formatDateFR(moto.dateAchat)],
        ["Prix d'achat", formatFCFA(moto.prixAchat, currency)],
        ["Vendeur", moto.vendeur],
        ["N° de facture", moto.factureNumero],
        ["Date de la facture", moto.factureDate ? formatDateFR(moto.factureDate) : null],
        ["Mode de paiement", moto.modePaiementAchat],
      ],
    },
  ];
}

/** Lecture de toutes les informations saisies sur la moto ; seuls les champs renseignés s'affichent. */
export function MotoInfoCard({
  moto,
  currency,
  onEdit,
}: {
  moto: Moto;
  currency: string;
  onEdit: () => void;
}) {
  const groups = sections(moto, currency).map((g) => ({
    ...g,
    rows: g.rows.filter(([, v]) => v != null && String(v).trim() !== ""),
  }));
  const filledExtras = groups.slice(0, 2).reduce((n, g) => n + g.rows.length, 0);

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold">Informations de la moto</h3>
        <Button type="button" size="sm" variant="outline" onClick={onEdit}>
          <Edit3 className="h-4 w-4" />
          <span>Compléter / modifier</span>
        </Button>
      </div>

      {filledExtras <= 2 && (
        <p className="mb-4 text-xs text-slate-500">
          La fiche technique, le propriétaire et la facture ne sont pas encore renseignés :
          utilisez « Compléter / modifier ».
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {groups.map((g) =>
          g.rows.length === 0 ? null : (
            <div key={g.title}>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {g.title}
              </h4>
              <dl className="space-y-1.5 text-sm">
                {g.rows.map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <dt className="text-slate-500">{label}</dt>
                    <dd className="text-right font-medium break-all">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )
        )}
      </div>
    </section>
  );
}
