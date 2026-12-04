/**
 * Outbox relay: delivers the events that SQL triggers wrote in the same transaction as the data
 * (005_outbox_evenements.sql). Each event goes to the modules of this app and, if KAFKA_BROKERS is set,
 * to Kafka for the services already extracted from the monolith (ADR-003).
 */
import { db, verifier } from "./db";
import { eventBus, type DomainEvent } from "./event-bus";
import { publierSurKafka } from "./kafka";
import { singleton } from "./kernel";

/** The modules that publish events. */
const SCHEMAS = ["partenaires", "reservation"] as const;
const LOT = 20;
/** Stops well before the 2-minute reservation of a batch ends: another instance could take it. */
const DUREE_MAX_LOT_MS = 60_000;

interface LigneOutbox {
  seq: number;
  id: string;
  type: string;
  cle: string;
  donnees: Record<string, unknown>;
  cree_le: string;
}

async function livrer(l: LigneOutbox) {
  const event: DomainEvent = { ...l.donnees, id: l.id, type: l.type, occurredAt: l.cree_le };
  const resultats = await Promise.allSettled([eventBus.publish(event), publierSurKafka(l.cle, event)]);
  const erreurs = resultats.flatMap((r) => (r.status === "rejected" ? [r.reason as unknown] : []));
  if (erreurs.length) throw new Error(erreurs.map((e) => (e instanceof Error ? e.message : String(e))).join(" | "));
}

/** Delivers one batch. Returns true if there may be more events waiting. */
async function relayerLot(schema: (typeof SCHEMAS)[number]): Promise<boolean> {
  const lot = verifier<LigneOutbox[]>(await db(schema).rpc("outbox_reserver", { p_limite: LOT })).sort((a, b) => a.seq - b.seq);
  if (lot.length === 0) return false;

  const limite = Date.now() + DUREE_MAX_LOT_MS;
  const publies: number[] = [];
  const echecs: Record<string, string> = {};
  const clesEnEchec = new Set<string>();
  for (const l of lot) {
    if (Date.now() > limite) break;
    if (clesEnEchec.has(l.cle)) continue; // keeps the order for this key
    try {
      await livrer(l);
      publies.push(l.seq);
    } catch (err) {
      clesEnEchec.add(l.cle);
      echecs[l.seq] = (err instanceof Error ? err.message : String(err)).slice(0, 500);
      console.error(`[outbox] ${schema} ${l.type} ${l.id} will be retried`, err);
    }
  }
  verifier(await db(schema).rpc("outbox_terminer", { p_reserves: lot.map((l) => l.seq), p_publies: publies, p_echecs: echecs }));
  return publies.length > 0;
}

const etat = singleton("outbox", () => ({ enCours: null as Promise<void> | null, encore: false, minuteur: false }));

async function relayerTout() {
  do {
    etat.encore = false;
    for (const schema of SCHEMAS) {
      try {
        while (await relayerLot(schema));
      } catch (err) {
        console.error(`[outbox] ${schema}: relay failed, it will be retried`, err);
      }
    }
  } while (etat.encore);
}

/** Delivers everything that is waiting. One pass at a time in this process; a call made meanwhile adds a pass. */
function relayer(): Promise<void> {
  etat.encore = true;
  etat.enCours ??= relayerTout().finally(() => {
    etat.enCours = null;
  });
  return etat.enCours;
}

/**
 * To call after a change that writes events. Waits up to 3 s, so the caller usually sees the result at once.
 * Never fails: the change is already saved, and the timer below delivers whatever is left.
 */
export async function livrerEvenements(): Promise<void> {
  let minuteur: NodeJS.Timeout | undefined;
  await Promise.race([relayer(), new Promise<void>((ok) => { minuteur = setTimeout(ok, 3_000); })]);
  clearTimeout(minuteur);
}

/** Retries, and delivers the events written without the app (pg_cron, SQL editor). Started by instrumentation.ts. */
export function demarrerRelais(intervalleMs = 10_000) {
  if (etat.minuteur) return;
  etat.minuteur = true;
  const tour = () => void relayer().finally(() => setTimeout(tour, intervalleMs).unref());
  tour();
}

/** Sends the full current state again, to fill or repair the copies (Elasticsearch, catalogue.*, reservation.offres). */
export async function republierTout() {
  for (const schema of SCHEMAS) verifier(await db(schema).rpc("republier"));
}
