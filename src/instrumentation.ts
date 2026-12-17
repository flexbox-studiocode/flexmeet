/** The deployed Next.js Node process runs continuously in the Coolify container. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (
      process.env.NEXT_PHASE === "phase-production-build" ||
      process.env.NEXT_PUBLIC_USE_MOCK_API === "true" ||
      !process.env.DATABASE_URL
    ) {
      return;
    }

    const { closeDueMeetings } = await import("@/server/closure");
    const runtime = globalThis as typeof globalThis & { flexmeetClosureStarted?: boolean };
    if (runtime.flexmeetClosureStarted) return;
    runtime.flexmeetClosureStarted = true;

    async function tick() {
      try {
        await closeDueMeetings();
      } catch {
        console.error("[flexmeet] automatic meeting closure failed, retrying next tick");
      } finally {
        // Align with minute boundaries, retry every 10 seconds without overlap.
        setTimeout(tick, 10_000 - (Date.now() % 10_000) + 50).unref();
      }
    }
    void tick();
  }
}
