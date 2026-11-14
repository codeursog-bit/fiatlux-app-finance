import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export async function ensureServerInfo() {
  const nodeId = process.env.NODE_ID?.trim() || "node-principal";
  const existing = await prisma.serverInfo.findUnique({ where: { id: 1 } });
  if (existing) {
    if (existing.nodeId !== nodeId) {
      return prisma.serverInfo.update({
        where: { id: 1 },
        data: { nodeId },
      });
    }
    return existing;
  }
  return prisma.serverInfo.create({
    data: {
      id: 1,
      instanceId: randomUUID(),
      nodeId,
    },
  });
}
