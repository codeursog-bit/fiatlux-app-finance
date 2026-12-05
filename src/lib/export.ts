"use client";

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { db, getMeta, setMeta } from "@/src/lib/db";
import {
  computeChauffeurStats,
  computeMotoStats,
  formatDateFR,
  formatFCFA,
  todayISO,
} from "@/src/lib/finance";
import { syncChangeEnvelopeSchema } from "@/src/lib/validation";
import {
  DEFAULT_APP_SETTINGS,
  DEPENSE_CATEGORIE_LABELS,
  MOTO_STATUT_LABELS,
  PANNE_STATUT_LABELS,
  type Affectation,
  type AppSettings,
  type Chauffeur,
  type Depense,
  type FondsMouvement,
  type Moto,
  type PaiementChauffeur,
  type Panne,
  type Recette,
} from "@/src/lib/types";

function escapeCsvCell(val: unknown): string {
  const s = val == null ? "" : String(val);
  if (s.includes(";") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCsvRows(
  headers: string[],
  rows: Array<Array<unknown>>,
  filename: string
): void {
  const lines = [
    headers.map(escapeCsvCell).join(";"),
    ...rows.map((r) => r.map(escapeCsvCell).join(";")),
  ];
  const csvContent = "\uFEFF" + lines.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  downloadBlob(blob, filename);
}

export async function exportTableCsv(
  kind: "motos" | "chauffeurs" | "recettes" | "depenses" | "pannes"
): Promise<void> {
  const dateSuffix = todayISO();
  const [motos, chauffeurs, recettes, depenses, pannes] = await Promise.all([
    db.motos.filter((m) => !m.deletedAt).toArray(),
    db.chauffeurs.filter((c) => !c.deletedAt).toArray(),
    db.recettes.filter((r) => !r.deletedAt).toArray(),
    db.depenses.filter((d) => !d.deletedAt).toArray(),
    db.pannes.filter((p) => !p.deletedAt).toArray(),
  ]);

  const motoById = new Map(motos.map((m) => [m.id, m]));
  const chauffeurById = new Map(chauffeurs.map((c) => [c.id, c]));

  if (kind === "motos") {
    exportCsvRows(
      [
        "Plaque",
        "Marque",
        "Modèle",
        "Date achat",
        "Prix achat (FCFA)",
        "Statut",
        "Prix vente (FCFA)",
        "Notes",
      ],
      motos.map((m) => [
        m.plaque,
        m.marque,
        m.modele,
        m.dateAchat,
        m.prixAchat,
        MOTO_STATUT_LABELS[m.statut],
        m.prixVente ?? "",
        m.notes ?? "",
      ]),
      `motoparc-motos-${dateSuffix}.csv`
    );
  } else if (kind === "chauffeurs") {
    exportCsvRows(
      [
        "Nom",
        "Téléphone",
        "Pièce identité",
        "Versement journalier (FCFA)",
        "Actif",
      ],
      chauffeurs.map((c) => [
        c.nom,
        c.telephone,
        c.pieceIdentite ?? "",
        c.versementJournalier,
        c.actif ? "Oui" : "Non",
      ]),
      `motoparc-chauffeurs-${dateSuffix}.csv`
    );
  } else if (kind === "recettes") {
    exportCsvRows(
      [
        "Date",
        "Moto",
        "Chauffeur",
        "Montant versé (FCFA)",
        "Montant attendu (FCFA)",
        "Écart (FCFA)",
        "Note",
      ],
      recettes
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((r) => [
          r.date,
          motoById.get(r.motoId)?.plaque ?? r.motoId,
          chauffeurById.get(r.chauffeurId)?.nom ?? r.chauffeurId,
          r.montantVerse,
          r.montantAttendu,
          r.montantVerse - r.montantAttendu,
          r.note ?? "",
        ]),
      `motoparc-recettes-${dateSuffix}.csv`
    );
  } else if (kind === "depenses") {
    exportCsvRows(
      ["Date", "Moto", "Catégorie", "Montant (FCFA)", "Note"],
      depenses
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((d) => [
          d.date,
          motoById.get(d.motoId)?.plaque ?? d.motoId,
          DEPENSE_CATEGORIE_LABELS[d.categorie],
          d.montant,
          d.note ?? "",
        ]),
      `motoparc-depenses-${dateSuffix}.csv`
    );
  } else {
    exportCsvRows(
      [
        "Date début",
        "Date fin",
        "Moto",
        "Statut",
        "Description",
        "Coût estimé (FCFA)",
        "Coût réel (FCFA)",
      ],
      pannes
        .sort((a, b) => b.dateDebut.localeCompare(a.dateDebut))
        .map((p) => [
          p.dateDebut,
          p.dateFin ?? "",
          motoById.get(p.motoId)?.plaque ?? p.motoId,
          PANNE_STATUT_LABELS[p.statut],
          p.description,
          p.coutEstime,
          p.coutReel ?? "",
        ]),
      `motoparc-pannes-${dateSuffix}.csv`
    );
  }
}

export async function exportMonthlyPdfReport(monthPrefix?: string): Promise<void> {
  const targetMonth = monthPrefix || todayISO().slice(0, 7);
  const [settings, motos, chauffeurs, affectations, recettes, depenses, pannes] =
    await Promise.all([
      getMeta<AppSettings>("appSettings", DEFAULT_APP_SETTINGS),
      db.motos.filter((m) => !m.deletedAt).toArray(),
      db.chauffeurs.filter((c) => !c.deletedAt).toArray(),
      db.affectations.filter((a) => !a.deletedAt).toArray(),
      db.recettes.filter((r) => !r.deletedAt).toArray(),
      db.depenses.filter((d) => !d.deletedAt).toArray(),
      db.pannes.filter((p) => !p.deletedAt).toArray(),
    ]);

  const monthRecettes = recettes.filter((r) => r.date.startsWith(targetMonth));
  const monthDepenses = depenses.filter((d) => d.date.startsWith(targetMonth));

  const totalRecettes = monthRecettes.reduce((s, r) => s + r.montantVerse, 0);
  const totalAttendu = monthRecettes.reduce((s, r) => s + r.montantAttendu, 0);
  const totalDepenses = monthDepenses.reduce((s, d) => s + d.montant, 0);
  const beneficeNet = totalRecettes - totalDepenses;
  const investTotal = motos.reduce((s, m) => s + m.prixAchat, 0);

  const [y, m] = targetMonth.split("-").map(Number);
  const monthLabel = new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const currency = settings.currency || "FCFA";

  const logo = await loadImageDataUrl("/brand/mark-black.png");
  if (logo) doc.addImage(logo, "PNG", 176, 8, 20, 17.6);

  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text(`${settings.businessName} — Rapport financier`, 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Période : ${monthLabel} · Généré le ${formatDateFR(todayISO())}`,
    14,
    25
  );

  autoTable(doc, {
    startY: 32,
    head: [["Indicateur mensuel", "Valeur"]],
    body: [
      ["Recettes encaissées", formatFCFA(totalRecettes, currency)],
      ["Versements attendus", formatFCFA(totalAttendu, currency)],
      ["Dépenses du mois", formatFCFA(totalDepenses, currency)],
      ["Bénéfice net du mois", formatFCFA(beneficeNet, currency)],
      ["Investissement total flotte", formatFCFA(investTotal, currency)],
    ],
    theme: "grid",
    headStyles: { fillColor: [5, 150, 105] },
    styles: { fontSize: 9 },
  });

  const afterSummaryY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 80;

  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text("Rentabilité cumulée par moto", 14, afterSummaryY + 10);

  autoTable(doc, {
    startY: afterSummaryY + 14,
    head: [["Plaque", "Modèle", "Recettes", "Dépenses", "Bénéfice net", "Amorti"]],
    body: motos.map((moto) => {
      const st = computeMotoStats(
        moto,
        recettes,
        depenses,
        pannes,
        affectations,
        chauffeurs
      );
      return [
        moto.plaque,
        `${moto.marque} ${moto.modele}`,
        formatFCFA(st.recettesCumulees, currency),
        formatFCFA(st.depensesCumulees, currency),
        formatFCFA(st.beneficeNet, currency),
        `${st.amortissementPct} %`,
      ];
    }),
    theme: "striped",
    headStyles: { fillColor: [15, 23, 42] },
    styles: { fontSize: 8.5 },
  });

  const afterMotosY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 150;

  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text("Classement des chauffeurs (cumul)", 14, afterMotosY + 10);

  const driverRows = chauffeurs
    .map((c) => ({
      c,
      st: computeChauffeurStats(c, recettes, affectations, motos),
    }))
    .sort((a, b) => b.st.totalVerse - a.st.totalVerse)
    .map(({ c, st }) => [
      c.nom,
      c.telephone,
      formatFCFA(st.totalVerse, currency),
      formatFCFA(st.impayes, currency),
      `${st.tauxRegularite} %`,
    ]);

  autoTable(doc, {
    startY: afterMotosY + 14,
    head: [["Chauffeur", "Téléphone", "Total versé", "Impayés", "Régularité"]],
    body: driverRows,
    theme: "striped",
    headStyles: { fillColor: [15, 23, 42] },
    styles: { fontSize: 8.5 },
  });

  doc.save(`motoparc-rapport-${targetMonth}.pdf`);
}

export interface FullBackupPayload {
  version: 1;
  exportedAt: string;
  settings: AppSettings;
  motos: Moto[];
  chauffeurs: Chauffeur[];
  affectations: Affectation[];
  recettes: Recette[];
  depenses: Depense[];
  pannes: Panne[];
  /** Absents des anciennes sauvegardes : dans ce cas ces tables ne sont pas touchées à la restauration. */
  paiementsChauffeur?: PaiementChauffeur[];
  fondsMouvements?: FondsMouvement[];
}

/** Charge une image du site en data URL (pour le PDF). Renvoie null si indisponible. */
async function loadImageDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function exportFullJsonBackup(label = "sauvegarde"): Promise<void> {
  const [
    settings,
    motos,
    chauffeurs,
    affectations,
    recettes,
    depenses,
    pannes,
    paiementsChauffeur,
    fondsMouvements,
  ] = await Promise.all([
    getMeta<AppSettings>("appSettings", DEFAULT_APP_SETTINGS),
    db.motos.toArray(),
    db.chauffeurs.toArray(),
    db.affectations.toArray(),
    db.recettes.toArray(),
    db.depenses.toArray(),
    db.pannes.toArray(),
    db.paiementsChauffeur.toArray(),
    db.fondsMouvements.toArray(),
  ]);

  const payload: FullBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    motos,
    chauffeurs,
    affectations,
    recettes,
    depenses,
    pannes,
    paiementsChauffeur,
    fondsMouvements,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  downloadBlob(blob, `motoparc-${label}-${todayISO()}.json`);
}

export function parseBackupFile(text: string): FullBackupPayload {
  const parsed = JSON.parse(text) as Partial<FullBackupPayload>;
  if (
    parsed.version !== 1 ||
    !Array.isArray(parsed.motos) ||
    !Array.isArray(parsed.chauffeurs) ||
    !Array.isArray(parsed.affectations) ||
    !Array.isArray(parsed.recettes) ||
    !Array.isArray(parsed.depenses) ||
    !Array.isArray(parsed.pannes)
  ) {
    throw new Error("Fichier de sauvegarde invalide ou corrompu.");
  }
  return parsed as FullBackupPayload;
}

export interface RestoreResult {
  /** Enregistrements remis en place. */
  imported: number;
  /** Enregistrements du fichier ignorés car invalides (avec la raison). */
  skipped: Array<{ table: string; id: string | null; error: string }>;
  /** Enregistrements présents avant mais absents du fichier : marqués supprimés. */
  removed: number;
}

type BackupTable =
  | "motos"
  | "chauffeurs"
  | "affectations"
  | "recettes"
  | "depenses"
  | "pannes"
  | "paiementsChauffeur"
  | "fondsMouvements";

const BACKUP_TABLES: BackupTable[] = [
  "motos",
  "chauffeurs",
  "affectations",
  "recettes",
  "depenses",
  "pannes",
  "paiementsChauffeur",
  "fondsMouvements",
];

/**
 * Remet l'application dans l'état exact de la sauvegarde, y compris sur les autres appareils.
 * - chaque enregistrement est validé (les invalides sont ignorés et listés) ;
 * - chaque enregistrement reçoit un updatedAt « maintenant » : sans cela, le serveur,
 *   qui a des versions plus récentes, refuserait la restauration ;
 * - ce qui existait mais n'est pas dans le fichier est marqué supprimé (et se propage).
 * Le moteur de synchro envoie ensuite le tout au serveur.
 */
export async function restoreFullBackup(
  backup: FullBackupPayload
): Promise<RestoreResult> {
  const now = new Date().toISOString();
  const skipped: RestoreResult["skipped"] = [];
  const accepted: Record<BackupTable, Array<Record<string, unknown>>> = {
    motos: [],
    chauffeurs: [],
    affectations: [],
    recettes: [],
    depenses: [],
    pannes: [],
    paiementsChauffeur: [],
    fondsMouvements: [],
  };

  const present = (t: BackupTable) => (backup[t] as unknown) !== undefined;

  for (const table of BACKUP_TABLES) {
    if (!present(table)) continue;
    for (const raw of backup[table] as unknown as Array<Record<string, unknown>>) {
      const check = syncChangeEnvelopeSchema.safeParse({ table, record: raw });
      if (!check.success) {
        const issue = check.error.issues[0];
        skipped.push({
          table,
          id: typeof raw?.id === "string" ? raw.id : null,
          error: `${issue?.path?.slice(1).join(".") || "enregistrement"} : ${issue?.message ?? "invalide"}`,
        });
        continue;
      }
      accepted[table].push({
        ...(check.data.record as Record<string, unknown>),
        updatedAt: now,
        syncStatus: "pending",
      });
    }
  }

  let imported = 0;
  let removed = 0;

  await db.transaction(
    "rw",
    [
      db.motos,
      db.chauffeurs,
      db.affectations,
      db.recettes,
      db.depenses,
      db.pannes,
      db.paiementsChauffeur,
      db.fondsMouvements,
      db.outbox,
      db.quarantine,
      db.meta,
    ],
    async () => {
      await db.outbox.clear();
      await db.quarantine.clear();

      for (const table of BACKUP_TABLES) {
        if (!present(table)) continue;
        const tbl = db[table] as unknown as import("dexie").Table<
          Record<string, unknown> & { id: string; deletedAt: string | null },
          string
        >;
        const incomingIds = new Set(accepted[table].map((r) => r.id as string));

        // Ce qui existe localement mais pas dans la sauvegarde est supprimé (et propagé)
        const existingRows = await tbl.toArray();
        for (const row of existingRows) {
          if (incomingIds.has(row.id) || row.deletedAt) continue;
          const tombstone = {
            ...row,
            deletedAt: now,
            updatedAt: now,
            syncStatus: "pending",
          };
          await tbl.put(tombstone);
          await db.outbox.add({
            table,
            recordId: row.id,
            operation: "delete",
            payload: tombstone as never,
            tentative: 0,
            lastError: null,
            createdAt: now,
          });
          removed++;
        }

        for (const record of accepted[table]) {
          await tbl.put(record as never);
          await db.outbox.add({
            table,
            recordId: record.id as string,
            operation: record.deletedAt ? "delete" : "update",
            payload: record as never,
            tentative: 0,
            lastError: null,
            createdAt: now,
          });
          imported++;
        }
      }

      if (backup.settings) {
        await setMeta("appSettings", backup.settings);
      }
    }
  );

  return { imported, skipped, removed };
}
