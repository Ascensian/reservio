/**
 * Publishes events to Kafka for the services extracted from the monolith (ADR-003).
 * Without KAFKA_BROKERS (plain `npm run dev`), it does nothing.
 */
import type { DomainEvent } from "./event-bus";
import { singleton } from "./kernel";

/** Only the events another service consumes: here, services/catalogue. */
const SUJETS: Record<string, string> = {
  OffrePubliee: "reservio.offres",
  OffreRetiree: "reservio.offres",
  NuiteesBloquees: "reservio.disponibilites",
  NuiteesLiberees: "reservio.disponibilites",
  NuiteesSynchronisees: "reservio.disponibilites",
};
const PARTITIONS = 3;
/** After a failure, the next events fail at once for this long: bookings must not wait for Kafka. */
const REPOS_MS = 10_000;

export const kafkaActif = () => Boolean(process.env.KAFKA_BROKERS);

async function connecter() {
  const { Admin, ProduceAcks, Producer, stringSerializers } = await import("@platformatic/kafka");
  const options = {
    clientId: "reservio-monolithe",
    bootstrapBrokers: process.env.KAFKA_BROKERS!.split(",").map((b) => b.trim()),
    retries: 1, // the outbox already retries
    connectTimeout: 3_000,
  };
  const admin = new Admin(options);
  try {
    const existants = await admin.listTopics();
    const manquants = [...new Set(Object.values(SUJETS))].filter((s) => !existants.includes(s));
    if (manquants.length) await admin.createTopics({ topics: manquants, partitions: PARTITIONS, replicas: 1 });
  } finally {
    await admin.close();
  }
  return new Producer({ ...options, serializers: stringSerializers, acks: ProduceAcks.ALL });
}

const etat = singleton("kafka", () => ({ producteur: null as ReturnType<typeof connecter> | null, enPanneJusqua: 0 }));

/** Resolves once Kafka has stored the event. Events with the same key stay in order. */
export async function publierSurKafka(cle: string, event: DomainEvent): Promise<void> {
  const topic = SUJETS[event.type];
  if (!topic || !kafkaActif()) return;
  if (Date.now() < etat.enPanneJusqua) throw new Error("Kafka is unavailable");
  try {
    etat.producteur ??= connecter().catch((err: unknown) => {
      etat.producteur = null; // to connect again next time
      throw err;
    });
    await (await etat.producteur).send({ messages: [{ topic, key: cle, value: JSON.stringify(event) }] });
  } catch (err) {
    etat.enPanneJusqua = Date.now() + REPOS_MS;
    throw err;
  }
}
