import { runPeerSyncCycle } from "../src/server/sync/peer-worker";

async function loop() {
  console.log("[MotoParc Sync Worker] Démarré (cycle toutes les 60 s).");
  while (true) {
    const res = await runPeerSyncCycle();
    if (res.ok) {
      if (res.pushed > 0 || res.pulled > 0) {
        console.log(
          `[MotoParc Sync Worker] Synchro OK: ${res.pushed} envoyé(s), ${res.pulled} reçu(s).`
        );
      }
    } else if (res.error && res.error !== "Backoff en cours") {
      console.warn(`[MotoParc Sync Worker] En attente: ${res.error}`);
    }
    await new Promise((r) => setTimeout(r, 60_000));
  }
}

loop().catch((err) => {
  console.error("[MotoParc Sync Worker] Erreur fatale:", err);
  process.exit(1);
});
