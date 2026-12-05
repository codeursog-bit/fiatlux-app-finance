-- CreateTable
CREATE TABLE "ChauffeurAccount" (
    "id" TEXT NOT NULL,
    "chauffeurId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT true,
    "permissions" TEXT NOT NULL DEFAULT '[]',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChauffeurAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VersementDeclare" (
    "id" TEXT NOT NULL,
    "chauffeurId" TEXT NOT NULL,
    "montant" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "declaredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "statut" TEXT NOT NULL DEFAULT 'en_attente',
    "montantRecu" INTEGER,
    "motif" TEXT,
    "decidedAt" TIMESTAMP(3),
    "recetteId" TEXT,

    CONSTRAINT "VersementDeclare_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ChauffeurAccount_chauffeurId_key" ON "ChauffeurAccount"("chauffeurId");
CREATE UNIQUE INDEX "ChauffeurAccount_username_key" ON "ChauffeurAccount"("username");
CREATE INDEX "VersementDeclare_chauffeurId_declaredAt_idx" ON "VersementDeclare"("chauffeurId", "declaredAt");
CREATE INDEX "VersementDeclare_statut_declaredAt_idx" ON "VersementDeclare"("statut", "declaredAt");
