/** Runs once when the server starts: delivers the events waiting in the outbox, then checks every 10 s. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { demarrerApplication } = await import("./app/server/modules/bootstrap");
  const { demarrerRelais, republierTout } = await import("./app/server/modules/shared/outbox");

  demarrerApplication();
  // Docker Compose: fills a new Elasticsearch, and repairs what it missed while the app ran without Kafka.
  if (process.env.REPUBLIER_AU_DEMARRAGE === "true")
    await republierTout().catch((err: unknown) => console.error("[outbox] republication failed", err));
  demarrerRelais();
}
