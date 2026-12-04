/** Microservice RÉSERVATION : cœur métier (R1 à R4), publie les événements via l'outbox. */
import { fileURLToPath } from "node:url";
import { assurerConnexion, busOk, fermerBus, publier } from "../../../shared/bus.ts";
import { baseOk, migrer, pool } from "../../../shared/db.ts";
import { creerService, demarrer, sante } from "../../../shared/http.ts";
import { routes } from "./controller.ts";
import { relayerOutbox, reservationsRepo } from "./repository.ts";

const app = await creerService({
  nom: "reservation",
  titre: "Réservio · Réservations",
  description: "Réservation en 2 étapes (créer puis payer), annulation R4. Base dédiée : reservation_db.",
});

await migrer(fileURLToPath(new URL("../sql", import.meta.url)));
await assurerConnexion();
sante(app, "reservation", { base: baseOk, bus: busOk });
routes(app);

// Relais de l'outbox : toutes les 500 ms, publie sur RabbitMQ ce qui a été validé en base.
let relaisEnCours = false;
setInterval(async () => {
  if (relaisEnCours || !busOk()) return;
  relaisEnCours = true;
  try {
    const n = await relayerOutbox(publier);
    if (n > 0) app.log.info(`[outbox] ${n} événement(s) publié(s)`);
  } catch (e) {
    app.log.error(e, "[outbox] publication échouée, nouvel essai au prochain passage");
  } finally {
    relaisEnCours = false;
  }
}, 500).unref();

// R2 : filet de sécurité, expire les réservations non payées même sans trafic.
setInterval(() => {
  reservationsRepo.expirer().catch((e) => app.log.error(e, "[R2] expiration échouée"));
}, 30_000).unref();

await demarrer(app, async () => {
  await fermerBus();
  await pool.end();
});
