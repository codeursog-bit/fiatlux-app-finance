-- Fiche moto complète
ALTER TABLE "Moto" ADD COLUMN "chassis" TEXT;
ALTER TABLE "Moto" ADD COLUMN "numeroMoteur" TEXT;
ALTER TABLE "Moto" ADD COLUMN "cylindree" TEXT;
ALTER TABLE "Moto" ADD COLUMN "couleur" TEXT;
ALTER TABLE "Moto" ADD COLUMN "anneeMiseEnCirculation" INTEGER;
ALTER TABLE "Moto" ADD COLUMN "genre" TEXT;
ALTER TABLE "Moto" ADD COLUMN "carrosserie" TEXT;
ALTER TABLE "Moto" ADD COLUMN "sourceEnergie" TEXT;
ALTER TABLE "Moto" ADD COLUMN "puissanceAdmin" TEXT;
ALTER TABLE "Moto" ADD COLUMN "placesAssises" INTEGER;
ALTER TABLE "Moto" ADD COLUMN "poidsVide" TEXT;
ALTER TABLE "Moto" ADD COLUMN "poidsChargeAutorise" TEXT;
ALTER TABLE "Moto" ADD COLUMN "chargeUtile" TEXT;
ALTER TABLE "Moto" ADD COLUMN "proprietaireNom" TEXT;
ALTER TABLE "Moto" ADD COLUMN "proprietaireProfession" TEXT;
ALTER TABLE "Moto" ADD COLUMN "proprietaireTelephone" TEXT;
ALTER TABLE "Moto" ADD COLUMN "proprietaireAdresse" TEXT;
ALTER TABLE "Moto" ADD COLUMN "immatProvisoire" TEXT;
ALTER TABLE "Moto" ADD COLUMN "precedenteImmat" TEXT;
ALTER TABLE "Moto" ADD COLUMN "recepisseDate" TEXT;
ALTER TABLE "Moto" ADD COLUMN "recepisseValiditeJusqu" TEXT;
ALTER TABLE "Moto" ADD COLUMN "factureNumero" TEXT;
ALTER TABLE "Moto" ADD COLUMN "factureDate" TEXT;
ALTER TABLE "Moto" ADD COLUMN "vendeur" TEXT;
ALTER TABLE "Moto" ADD COLUMN "modePaiementAchat" TEXT;

-- CreateTable
CREATE TABLE "PaiementChauffeur" (
    "id" TEXT NOT NULL,
    "chauffeurId" TEXT NOT NULL,
    "mois" TEXT NOT NULL,
    "baseRecette" INTEGER NOT NULL,
    "pourcentage" INTEGER NOT NULL,
    "montant" INTEGER NOT NULL,
    "datePaiement" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "syncStatus" TEXT NOT NULL DEFAULT 'synced',

    CONSTRAINT "PaiementChauffeur_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FondsMouvement" (
    "id" TEXT NOT NULL,
    "chauffeurId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "montant" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "syncStatus" TEXT NOT NULL DEFAULT 'synced',

    CONSTRAINT "FondsMouvement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PaiementChauffeur_chauffeurId_idx" ON "PaiementChauffeur"("chauffeurId");
CREATE INDEX "PaiementChauffeur_mois_idx" ON "PaiementChauffeur"("mois");
CREATE INDEX "PaiementChauffeur_updatedAt_idx" ON "PaiementChauffeur"("updatedAt");
CREATE INDEX "FondsMouvement_chauffeurId_idx" ON "FondsMouvement"("chauffeurId");
CREATE INDEX "FondsMouvement_date_idx" ON "FondsMouvement"("date");
CREATE INDEX "FondsMouvement_updatedAt_idx" ON "FondsMouvement"("updatedAt");
