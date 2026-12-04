/**
 * Bus d'événements entre microservices : RabbitMQ (AMQP), échange « topic » durable.
 * Remplace le bus en mémoire de la V1 : un événement survit au redémarrage d'un service.
 *
 *  - publier()  : message persistant, confirmé par le broker (publisher confirms).
 *  - abonner()  : une file durable PAR service abonné ; un échec est rejoué 5 fois
 *                 (délai croissant) puis part dans la file des lettres mortes reservio.dlq.
 */
import { randomUUID } from "node:crypto";
import amqp from "amqplib";
import { attendre, variable } from "./kernel.ts";

export const ECHANGE = "reservio.evenements";
const ECHANGE_DLX = "reservio.dlx";
const FILE_DLQ = "reservio.dlq";
const TENTATIVES_MAX = 5;

export interface Evenement {
  type: string;
  id: string;
  occurredAt: string;
  [cle: string]: unknown;
}

type Gestionnaire = (e: Evenement) => Promise<void>;
interface Abonnement {
  file: string;
  types: string[];
  gestionnaire: Gestionnaire;
}

let connexion: amqp.ChannelModel | null = null;
let canal: amqp.ConfirmChannel | null = null;
let enCours: Promise<void> | null = null;
const abonnements: Abonnement[] = [];

async function installer(c: amqp.ConfirmChannel) {
  await c.assertExchange(ECHANGE, "topic", { durable: true });
  await c.assertExchange(ECHANGE_DLX, "fanout", { durable: true });
  await c.assertQueue(FILE_DLQ, { durable: true });
  await c.bindQueue(FILE_DLQ, ECHANGE_DLX, "");
  // Un message à la fois par service : l'ordre Confirmée -> Annulée d'une même réservation est respecté.
  await c.prefetch(1);
  for (const a of abonnements) await consommer(c, a);
}

async function connecter(): Promise<void> {
  const url = variable("RABBITMQ_URL");
  for (let essai = 1; ; essai++) {
    try {
      const conn = await amqp.connect(url);
      const c = await conn.createConfirmChannel();
      conn.on("error", (e) => console.error("[bus] erreur de connexion", e.message));
      conn.on("close", () => {
        console.warn("[bus] connexion fermée, reconnexion…");
        connexion = null;
        canal = null;
        void assurerConnexion();
      });
      await installer(c);
      connexion = conn;
      canal = c;
      console.info("[bus] connecté à RabbitMQ");
      return;
    } catch (e) {
      console.info(`[bus] RabbitMQ pas encore prêt (essai ${essai}) : ${(e as Error).message}`);
      await attendre(Math.min(2_000 * essai, 10_000));
    }
  }
}

export function assurerConnexion(): Promise<void> {
  if (canal) return Promise.resolve();
  enCours ??= connecter().finally(() => {
    enCours = null;
  });
  return enCours;
}

export async function publier(type: string, donnees: Record<string, unknown>, id: string = randomUUID()): Promise<void> {
  await assurerConnexion();
  const evenement: Evenement = { ...donnees, type, id, occurredAt: new Date().toISOString() };
  canal!.publish(ECHANGE, type, Buffer.from(JSON.stringify(evenement)), {
    persistent: true,
    contentType: "application/json",
    messageId: id,
    type,
  });
  await canal!.waitForConfirms();
}

async function consommer(c: amqp.ConfirmChannel, { file, types, gestionnaire }: Abonnement) {
  await c.assertQueue(file, { durable: true, deadLetterExchange: ECHANGE_DLX });
  for (const t of types) await c.bindQueue(file, ECHANGE, t);
  await c.consume(file, async (msg) => {
    if (!msg) return;
    const tentative = Number(msg.properties.headers?.["x-tentative"] ?? 0);
    try {
      const e = JSON.parse(msg.content.toString()) as Evenement;
      await gestionnaire(e);
      c.ack(msg);
    } catch (err) {
      console.error(`[bus] ${file} : échec du traitement (tentative ${tentative + 1}/${TENTATIVES_MAX})`, err);
      if (tentative + 1 >= TENTATIVES_MAX) {
        c.nack(msg, false, false); // -> reservio.dlq
        return;
      }
      await attendre(1_000 * 2 ** tentative);
      c.sendToQueue(file, msg.content, { ...msg.properties, headers: { ...msg.properties.headers, "x-tentative": tentative + 1 } });
      c.ack(msg);
    }
  });
  console.info(`[bus] file ${file} abonnée à ${types.join(", ")}`);
}

/** Abonne ce service à des types d'événements (une file durable par service). */
export async function abonner(file: string, types: string[], gestionnaire: Gestionnaire) {
  const a = { file, types, gestionnaire };
  abonnements.push(a);
  if (canal) await consommer(canal, a);
  else await assurerConnexion();
}

export const busOk = () => canal !== null;

export async function fermerBus() {
  await connexion?.close().catch(() => {});
}
