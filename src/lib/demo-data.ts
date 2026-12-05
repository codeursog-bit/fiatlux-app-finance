"use client";

import { db, getMeta, setMeta } from "@/src/lib/db";
import { linkedDepenseId } from "@/src/lib/repositories/pannes";
import { addDaysISO, todayISO } from "@/src/lib/finance";
import { MOTO_EXTRA_DEFAULTS } from "@/src/lib/types";
import type {
  Affectation,
  Chauffeur,
  Depense,
  Moto,
  Panne,
  Recette,
} from "@/src/lib/types";

/** Vrai si l'appareil contient de vraies données (hors mode démo). */
export async function hasRealData(): Promise<boolean> {
  if (await getMeta<boolean>("demoMode", false)) return false;
  const counts = await Promise.all([
    db.motos.filter((r) => !r.deletedAt).count(),
    db.chauffeurs.filter((r) => !r.deletedAt).count(),
    db.recettes.filter((r) => !r.deletedAt).count(),
    db.depenses.filter((r) => !r.deletedAt).count(),
    db.pannes.filter((r) => !r.deletedAt).count(),
    db.affectations.filter((r) => !r.deletedAt).count(),
  ]);
  return counts.some((c) => c > 0);
}

/**
 * Charge un jeu de test LOCAL à cet appareil. Il n'est jamais envoyé au serveur
 * (la synchronisation est suspendue tant que le mode démo est actif) et il est refusé
 * s'il existe déjà de vraies données, pour ne jamais les écraser.
 */
export async function loadDemoData(): Promise<void> {
  if (await hasRealData()) {
    throw new Error(
      "Cet appareil contient déjà de vraies données. Les données de test ne peuvent être chargées que sur une application vide."
    );
  }
  const now = new Date().toISOString();
  const today = todayISO();

  const motoIds = [
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
  ];

  const chauffeurIds = [
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
  ];

  const motos: Moto[] = [
    {
      id: motoIds[0],
      plaque: "BZ-412-KM",
      marque: "Bajaj",
      modele: "Boxer BM 150",
      dateAchat: addDaysISO(today, -180),
      prixAchat: 650000,
      statut: "en_service",
      prixVente: null,
      photo: null,
      notes: "Moto principale secteur Bacongo",
      ...MOTO_EXTRA_DEFAULTS,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
    {
      id: motoIds[1],
      plaque: "BZ-809-LT",
      marque: "TVS",
      modele: "Star HLX 150",
      dateAchat: addDaysISO(today, -150),
      prixAchat: 700000,
      statut: "en_service",
      prixVente: null,
      photo: null,
      notes: "Entretien vidange régulier tous les 2000 km",
      ...MOTO_EXTRA_DEFAULTS,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
    {
      id: motoIds[2],
      plaque: "BZ-194-CR",
      marque: "Haojue",
      modele: "HJ 150-9",
      dateAchat: addDaysISO(today, -120),
      prixAchat: 620000,
      statut: "en_panne",
      prixVente: null,
      photo: null,
      notes: "Immobilisée pour réfection boîte de vitesse",
      ...MOTO_EXTRA_DEFAULTS,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
    {
      id: motoIds[3],
      plaque: "PN-532-AB",
      marque: "Bajaj",
      modele: "Boxer BM 125",
      dateAchat: addDaysISO(today, -95),
      prixAchat: 580000,
      statut: "en_service",
      prixVente: null,
      photo: null,
      notes: null,
      ...MOTO_EXTRA_DEFAULTS,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
    {
      id: motoIds[4],
      plaque: "BZ-027-NX",
      marque: "Dayun",
      modele: "DY 150-12",
      dateAchat: addDaysISO(today, -240),
      prixAchat: 540000,
      statut: "en_maintenance",
      prixVente: null,
      photo: null,
      notes: "Révision freins et kit chaîne",
      ...MOTO_EXTRA_DEFAULTS,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
  ];

  const chauffeurs: Chauffeur[] = [
    {
      id: chauffeurIds[0],
      nom: "Jean-Paul Moukala",
      telephone: "+242 06 614 28 90",
      pieceIdentite: "CNI-2024-88412",
      versementJournalier: 12000,
      actif: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
    {
      id: chauffeurIds[1],
      nom: "Brice Nganga",
      telephone: "+242 05 538 71 04",
      pieceIdentite: "CNI-2023-44901",
      versementJournalier: 12000,
      actif: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
    {
      id: chauffeurIds[2],
      nom: "Arsène Loubaki",
      telephone: "+242 06 892 15 33",
      pieceIdentite: null,
      versementJournalier: 10000,
      actif: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
    {
      id: chauffeurIds[3],
      nom: "Cédric Massamba",
      telephone: "+242 04 410 66 19",
      pieceIdentite: "CNI-2025-11028",
      versementJournalier: 11000,
      actif: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
  ];

  const affectations: Affectation[] = [
    {
      id: crypto.randomUUID(),
      motoId: motoIds[0],
      chauffeurId: chauffeurIds[0],
      dateDebut: addDaysISO(today, -60),
      dateFin: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
    {
      id: crypto.randomUUID(),
      motoId: motoIds[1],
      chauffeurId: chauffeurIds[1],
      dateDebut: addDaysISO(today, -60),
      dateFin: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
    {
      id: crypto.randomUUID(),
      motoId: motoIds[2],
      chauffeurId: chauffeurIds[2],
      dateDebut: addDaysISO(today, -60),
      dateFin: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
    {
      id: crypto.randomUUID(),
      motoId: motoIds[3],
      chauffeurId: chauffeurIds[3],
      dateDebut: addDaysISO(today, -45),
      dateFin: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
  ];

  const recettes: Recette[] = [];
  const depenses: Depense[] = [];

  for (let offset = 40; offset >= 1; offset--) {
    const d = addDaysISO(today, -offset);
    // Moto 0 : très régulière
    recettes.push({
      id: crypto.randomUUID(),
      motoId: motoIds[0],
      chauffeurId: chauffeurIds[0],
      date: d,
      montantVerse: offset % 9 === 0 ? 10000 : 12000,
      montantAttendu: 12000,
      note: offset % 9 === 0 ? "Reste 2 000 FCFA promis demain" : null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    });

    // Moto 1 : régulière sauf dimanche
    if (offset % 7 !== 0) {
      recettes.push({
        id: crypto.randomUUID(),
        motoId: motoIds[1],
        chauffeurId: chauffeurIds[1],
        date: d,
        montantVerse: offset % 5 === 0 ? 11000 : 12000,
        montantAttendu: 12000,
        note: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: "pending",
      });
    }

    // Moto 2 : active jusqu'à la panne (il y a 9 jours)
    if (offset > 9) {
      recettes.push({
        id: crypto.randomUUID(),
        motoId: motoIds[2],
        chauffeurId: chauffeurIds[2],
        date: d,
        montantVerse: offset % 4 === 0 ? 8000 : 10000,
        montantAttendu: 10000,
        note: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: "pending",
      });
    }

    // Moto 3 : quelques retards de versement
    if (offset <= 35 && offset % 6 !== 0) {
      recettes.push({
        id: crypto.randomUUID(),
        motoId: motoIds[3],
        chauffeurId: chauffeurIds[3],
        date: d,
        montantVerse: offset % 3 === 0 ? 9000 : 11000,
        montantAttendu: 11000,
        note: offset % 3 === 0 ? "Retard trafic pluie" : null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: "pending",
      });
    }
  }

  // Dépenses réalistes
  depenses.push(
    {
      id: crypto.randomUUID(),
      motoId: motoIds[0],
      panneId: null,
      categorie: "entretien",
      montant: 15000,
      date: addDaysISO(today, -25),
      note: "Vidange + filtre à huile + bougie",
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
    {
      id: crypto.randomUUID(),
      motoId: motoIds[1],
      panneId: null,
      categorie: "assurance",
      montant: 45000,
      date: addDaysISO(today, -30),
      note: "Renouvellement assurance annuelle",
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
    {
      id: crypto.randomUUID(),
      motoId: motoIds[3],
      panneId: null,
      categorie: "pieces",
      montant: 28000,
      date: addDaysISO(today, -14),
      note: "Pneu arrière neuf + chambre à air",
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
    {
      id: crypto.randomUUID(),
      motoId: motoIds[4],
      panneId: null,
      categorie: "taxes",
      montant: 18000,
      date: addDaysISO(today, -18),
      note: "Patente trimestrielle mairie",
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    }
  );

  // 2 Pannes : une résolue avec dépense liée, une ouverte depuis 9 jours (alerte > 7j)
  const resolvedPanneId = crypto.randomUUID();
  const openPanneId = crypto.randomUUID();

  const pannes: Panne[] = [
    {
      id: resolvedPanneId,
      motoId: motoIds[0],
      dateDebut: addDaysISO(today, -32),
      dateFin: addDaysISO(today, -30),
      description: "Remplacement câble d'embrayage et plaquettes",
      coutEstime: 20000,
      coutReel: 18500,
      statut: "resolue",
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
    {
      id: openPanneId,
      motoId: motoIds[2],
      dateDebut: addDaysISO(today, -9),
      dateFin: null,
      description: "Boîte de vitesse bloquée en 3e — attente pignon de rechange",
      coutEstime: 55000,
      coutReel: null,
      statut: "en_reparation",
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: "pending",
    },
  ];

  depenses.push({
    id: linkedDepenseId(resolvedPanneId),
    motoId: motoIds[0],
    panneId: resolvedPanneId,
    categorie: "reparation",
    montant: 18500,
    date: addDaysISO(today, -30),
    note: "Réparation panne : Remplacement câble d'embrayage et plaquettes",
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: "pending",
  });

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
      await Promise.all([
        db.motos.clear(),
        db.chauffeurs.clear(),
        db.affectations.clear(),
        db.recettes.clear(),
        db.depenses.clear(),
        db.pannes.clear(),
        db.paiementsChauffeur.clear(),
        db.fondsMouvements.clear(),
        db.outbox.clear(),
        db.quarantine.clear(),
      ]);

      await db.motos.bulkAdd(motos);
      await db.chauffeurs.bulkAdd(chauffeurs);
      await db.affectations.bulkAdd(affectations);
      await db.recettes.bulkAdd(recettes);
      await db.depenses.bulkAdd(depenses);
      await db.pannes.bulkAdd(pannes);
      await db.meta.put({ key: "demoMode", value: true });
    }
  );
}

/**
 * Efface les données de l'application.
 * - Mode démo : tout est simplement retiré de cet appareil (rien n'a jamais été envoyé).
 * - Données réelles : chaque enregistrement est marqué supprimé et la suppression est
 *   envoyée au serveur puis aux autres appareils (sinon ils réapparaîtraient).
 */
export async function clearAllBusinessData(): Promise<{ mode: "demo" | "real"; count: number }> {
  const demo = await getMeta<boolean>("demoMode", false);
  const now = new Date().toISOString();
  let count = 0;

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
      if (demo) {
        await Promise.all([
          db.motos.clear(),
          db.chauffeurs.clear(),
          db.affectations.clear(),
          db.recettes.clear(),
          db.depenses.clear(),
          db.pannes.clear(),
          db.paiementsChauffeur.clear(),
          db.fondsMouvements.clear(),
          db.outbox.clear(),
          db.quarantine.clear(),
        ]);
        await db.meta.put({ key: "demoMode", value: false });
        // Le curseur repart de zéro : les vraies données du serveur seront retéléchargées
        await db.meta.put({ key: "serverSeq", value: 0 });
        await db.meta.put({ key: "serverInstanceId", value: null });
        return;
      }

      await db.outbox.clear();
      await db.quarantine.clear();
      const tables = [
        ["motos", db.motos],
        ["chauffeurs", db.chauffeurs],
        ["affectations", db.affectations],
        ["recettes", db.recettes],
        ["depenses", db.depenses],
        ["pannes", db.pannes],
        ["paiementsChauffeur", db.paiementsChauffeur],
        ["fondsMouvements", db.fondsMouvements],
      ] as const;
      for (const [name, tbl] of tables) {
        const rows = await (tbl as unknown as import("dexie").Table<
          Record<string, unknown> & { id: string; deletedAt: string | null },
          string
        >).toArray();
        for (const row of rows) {
          if (row.deletedAt) continue;
          const tombstone = { ...row, deletedAt: now, updatedAt: now, syncStatus: "pending" };
          await (tbl as unknown as import("dexie").Table<unknown, string>).put(tombstone);
          await db.outbox.add({
            table: name,
            recordId: row.id,
            operation: "delete",
            payload: tombstone as never,
            tentative: 0,
            lastError: null,
            createdAt: now,
          });
          count++;
        }
      }
    }
  );

  return { mode: demo ? "demo" : "real", count };
}
