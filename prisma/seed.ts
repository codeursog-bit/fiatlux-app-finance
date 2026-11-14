import { PrismaClient } from "@prisma/client";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { verifyPassword } from "../src/server/auth/crypto";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "Administrateur";

  if (!email || !password) {
    throw new Error(
      "ADMIN_EMAIL et ADMIN_PASSWORD doivent être définis dans le fichier .env avant de lancer le seed."
    );
  }

  if (password.length < 8) {
    throw new Error(
      "ADMIN_PASSWORD doit contenir au moins 8 caractères pour des raisons de sécurité."
    );
  }

  // Le hash n'est régénéré que si le mot de passe a réellement changé : sinon chaque
  // redémarrage du serveur déconnecterait toutes les sessions ouvertes.
  const existing = await prisma.user.findUnique({ where: { email } });
  const passwordUnchanged = existing ? verifyPassword(password, existing.passwordHash) : false;

  const user = existing && passwordUnchanged
    ? await prisma.user.update({ where: { email }, data: { name } })
    : await prisma.user.upsert({
        where: { email },
        update: { name, passwordHash: hashPassword(password) },
        create: { email, name, passwordHash: hashPassword(password) },
      });

  const nodeId = process.env.NODE_ID?.trim() || "node-principal";
  const existingInfo = await prisma.serverInfo.findUnique({
    where: { id: 1 },
  });

  if (!existingInfo) {
    await prisma.serverInfo.create({
      data: {
        id: 1,
        instanceId: randomUUID(),
        nodeId,
      },
    });
  } else if (existingInfo.nodeId !== nodeId) {
    await prisma.serverInfo.update({
      where: { id: 1 },
      data: { nodeId },
    });
  }

  console.log(`Compte administrateur synchronisé : ${user.email} (${user.name})`);
}

main()
  .catch((err) => {
    console.error("Erreur lors du seed :", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
