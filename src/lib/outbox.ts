import { db } from "@/src/lib/db";
import type { OutboxEntry } from "@/src/lib/types";

/**
 * Ajoute une modification à la file d'envoi en remplaçant les anciennes entrées du même
 * enregistrement : chaque entrée contient déjà l'état complet, donc seule la dernière compte.
 * À appeler dans une transaction Dexie qui inclut db.outbox.
 */
export async function outboxPut(entry: Omit<OutboxEntry, "id">): Promise<void> {
  await db.outbox.where("recordId").equals(entry.recordId).delete();
  await db.outbox.add(entry);
}
