export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startBackgroundPeerWorker } = await import(
      "@/src/server/sync/peer-worker"
    );
    startBackgroundPeerWorker();
  }
}
