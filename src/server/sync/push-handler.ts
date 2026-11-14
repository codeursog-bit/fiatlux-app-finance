import type { SyncChangeEnvelope } from "@/src/lib/types";
import { type RejectedChange, validateEnvelopes } from "@/src/lib/validation";
import { type ApplyChangesSummary, applyChanges } from "@/src/server/sync/apply";

export interface PushOutcome extends Partial<ApplyChangesSummary> {
  ok: true;
  rejected: RejectedChange[];
}

/**
 * Valide puis applique un lot. Si le lot entier échoue en base, chaque changement est
 * réessayé seul : un enregistrement problématique ne bloque plus tous les autres.
 */
export async function handlePush(
  rawChanges: unknown[],
  origin: string
): Promise<PushOutcome> {
  const { valid, rejected } = validateEnvelopes(rawChanges);
  const changes = valid as unknown as SyncChangeEnvelope[];

  try {
    const summary = await applyChanges(changes, origin);
    return { ok: true, ...summary, rejected };
  } catch (batchError) {
    console.error("[sync] lot refusé, nouvel essai un par un :", batchError);
    const results: ApplyChangesSummary["results"] = [];
    let latestSeq = 0;
    let instanceId = "";
    for (const change of changes) {
      try {
        const one = await applyChanges([change], origin);
        results.push(...one.results);
        latestSeq = Math.max(latestSeq, one.latestSeq);
        instanceId = one.instanceId;
      } catch (err) {
        rejected.push({
          table: change.table,
          id: change.record.id,
          error:
            err instanceof Error
              ? `Erreur base de données : ${err.message.slice(0, 200)}`
              : "Erreur base de données",
        });
      }
    }
    return { ok: true, results, latestSeq, instanceId, rejected };
  }
}
