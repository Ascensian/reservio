/** Keeps the index up to date with the events of Partenaires (offers) and Réservation (nights), read from Kafka. */
import { Consumer, stringDeserializers } from "@platformatic/kafka";
import { enregistrerOffre, modifierNuits, remplacerNuits, type Offre } from "./index-offres.ts";

const BROKERS = (process.env.KAFKA_BROKERS ?? "localhost:9092").split(",").map((b) => b.trim());
/** Created by the monolith (modules/shared/kafka.ts). */
const SUJETS = ["reservio.offres", "reservio.disponibilites"];

/** The contract with the monolith: partenaires/events.ts and reservation/events.ts. */
type Evenement =
  | ({ type: "OffrePubliee" | "OffreRetiree"; offreId: string; typeOffre: Offre["type"] } & Omit<Offre, "id" | "type">)
  | { type: "NuiteesBloquees" | "NuiteesLiberees" | "NuiteesSynchronisees"; offreId: string; nuits: string[] };

/** Idempotent: Kafka can deliver an event again. */
export async function appliquer(e: Evenement): Promise<void> {
  switch (e.type) {
    case "OffrePubliee":
    case "OffreRetiree":
      await enregistrerOffre({
        id: e.offreId, partenaireId: e.partenaireId, type: e.typeOffre, titre: e.titre, ville: e.ville,
        prix: e.prix, actif: e.actif, misAJourLe: e.misAJourLe,
      });
      return;
    case "NuiteesBloquees":
      return modifierNuits(e.offreId, "bloquer", e.nuits);
    case "NuiteesLiberees":
      return modifierNuits(e.offreId, "liberer", e.nuits);
    case "NuiteesSynchronisees":
      await remplacerNuits(e.offreId, e.nuits);
  }
}

const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

function lireEvenement(valeur: string): Evenement | null {
  try {
    return JSON.parse(valeur) as Evenement;
  } catch {
    return null;
  }
}

/** Elasticsearch down: waits and tries again, so no event is skipped and the order is kept. */
async function appliquerAvecReprise(e: Evenement) {
  for (let attente = 1_000; ; attente = Math.min(attente * 2, 30_000)) {
    try {
      return await appliquer(e);
    } catch (err) {
      console.error(`[evenements] ${e.type} ${e.offreId}: new try in ${attente / 1000} s`, err);
      await pause(attente);
    }
  }
}

async function consommer() {
  const consumer = new Consumer({ groupId: "catalogue", clientId: "catalogue", bootstrapBrokers: BROKERS, deserializers: stringDeserializers });
  try {
    // "earliest": a new service starts with the oldest event still in Kafka.
    const flux = await consumer.consume({ topics: SUJETS, autocommit: false, mode: "committed", fallbackMode: "earliest" });
    console.info("[evenements] connected to Kafka");
    for await (const message of flux) {
      const e = lireEvenement(message.value);
      if (e) await appliquerAvecReprise(e);
      else console.error(`[evenements] unreadable message skipped: ${message.topic}/${message.partition}/${message.offset}`);
      await message.commit(); // only once the index is up to date
    }
  } finally {
    await consumer.close(true);
  }
}

/** Never ends: connects again after an error (Kafka not started yet, topics not created yet...). */
export async function suivreEvenements() {
  for (;;) {
    try {
      await consommer();
    } catch (err) {
      console.error("[evenements] Kafka unavailable, new try in 5 s:", err instanceof Error ? err.message : err);
    }
    await pause(5_000);
  }
}
