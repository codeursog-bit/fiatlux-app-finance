-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Moto" (
    "id" TEXT NOT NULL,
    "plaque" TEXT NOT NULL,
    "marque" TEXT NOT NULL,
    "modele" TEXT NOT NULL,
    "dateAchat" TEXT NOT NULL,
    "prixAchat" INTEGER NOT NULL,
    "statut" TEXT NOT NULL,
    "prixVente" INTEGER,
    "photo" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "syncStatus" TEXT NOT NULL DEFAULT 'synced',

    CONSTRAINT "Moto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Chauffeur" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "telephone" TEXT NOT NULL,
    "pieceIdentite" TEXT,
    "versementJournalier" INTEGER NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "syncStatus" TEXT NOT NULL DEFAULT 'synced',

    CONSTRAINT "Chauffeur_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Affectation" (
    "id" TEXT NOT NULL,
    "chauffeurId" TEXT NOT NULL,
    "motoId" TEXT NOT NULL,
    "dateDebut" TEXT NOT NULL,
    "dateFin" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "syncStatus" TEXT NOT NULL DEFAULT 'synced',

    CONSTRAINT "Affectation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Recette" (
    "id" TEXT NOT NULL,
    "motoId" TEXT NOT NULL,
    "chauffeurId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "montantVerse" INTEGER NOT NULL,
    "montantAttendu" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "syncStatus" TEXT NOT NULL DEFAULT 'synced',

    CONSTRAINT "Recette_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Depense" (
    "id" TEXT NOT NULL,
    "motoId" TEXT NOT NULL,
    "panneId" TEXT,
    "categorie" TEXT NOT NULL,
    "montant" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "syncStatus" TEXT NOT NULL DEFAULT 'synced',

    CONSTRAINT "Depense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Panne" (
    "id" TEXT NOT NULL,
    "motoId" TEXT NOT NULL,
    "dateDebut" TEXT NOT NULL,
    "dateFin" TEXT,
    "description" TEXT NOT NULL,
    "coutEstime" INTEGER NOT NULL,
    "coutReel" INTEGER,
    "statut" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "syncStatus" TEXT NOT NULL DEFAULT 'synced',

    CONSTRAINT "Panne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Change" (
    "seq" SERIAL NOT NULL,
    "table" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Change_pkey" PRIMARY KEY ("seq")
);

-- CreateTable
CREATE TABLE "ServerInfo" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "instanceId" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServerInfo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncPeer" (
    "id" TEXT NOT NULL,
    "peerUrl" TEXT NOT NULL,
    "peerInstanceId" TEXT,
    "lastPushedSeq" INTEGER NOT NULL DEFAULT 0,
    "lastPulledSeq" INTEGER NOT NULL DEFAULT 0,
    "lastSyncAt" TIMESTAMP(3),
    "lastError" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SyncPeer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Moto_plaque_idx" ON "Moto"("plaque");

-- CreateIndex
CREATE INDEX "Moto_updatedAt_idx" ON "Moto"("updatedAt");

-- CreateIndex
CREATE INDEX "Moto_deletedAt_idx" ON "Moto"("deletedAt");

-- CreateIndex
CREATE INDEX "Chauffeur_updatedAt_idx" ON "Chauffeur"("updatedAt");

-- CreateIndex
CREATE INDEX "Chauffeur_deletedAt_idx" ON "Chauffeur"("deletedAt");

-- CreateIndex
CREATE INDEX "Affectation_chauffeurId_idx" ON "Affectation"("chauffeurId");

-- CreateIndex
CREATE INDEX "Affectation_motoId_idx" ON "Affectation"("motoId");

-- CreateIndex
CREATE INDEX "Affectation_updatedAt_idx" ON "Affectation"("updatedAt");

-- CreateIndex
CREATE INDEX "Recette_motoId_idx" ON "Recette"("motoId");

-- CreateIndex
CREATE INDEX "Recette_chauffeurId_idx" ON "Recette"("chauffeurId");

-- CreateIndex
CREATE INDEX "Recette_date_idx" ON "Recette"("date");

-- CreateIndex
CREATE INDEX "Recette_updatedAt_idx" ON "Recette"("updatedAt");

-- CreateIndex
CREATE INDEX "Depense_motoId_idx" ON "Depense"("motoId");

-- CreateIndex
CREATE INDEX "Depense_panneId_idx" ON "Depense"("panneId");

-- CreateIndex
CREATE INDEX "Depense_date_idx" ON "Depense"("date");

-- CreateIndex
CREATE INDEX "Depense_updatedAt_idx" ON "Depense"("updatedAt");

-- CreateIndex
CREATE INDEX "Panne_motoId_idx" ON "Panne"("motoId");

-- CreateIndex
CREATE INDEX "Panne_statut_idx" ON "Panne"("statut");

-- CreateIndex
CREATE INDEX "Panne_updatedAt_idx" ON "Panne"("updatedAt");

-- CreateIndex
CREATE INDEX "Change_table_recordId_idx" ON "Change"("table", "recordId");

-- CreateIndex
CREATE INDEX "Change_origin_idx" ON "Change"("origin");
