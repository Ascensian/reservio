/** Microservice CLIENTS : comptes voyageurs, R7 (purge RGPD à 3 ans). */
import { fileURLToPath } from "node:url";
import { abonner, busOk, fermerBus } from "../../../shared/bus.ts";
import { baseOk, migrer, pool } from "../../../shared/db.ts";
import { creerService, demarrer, sante } from "../../../shared/http.ts";
import { routes } from "./controller.ts";
import { clientsRepo } from "./repository.ts";

const app = await creerService({
  nom: "clients",
  titre: "Réservio · Clients",
  description: "Inscription des voyageurs (Keycloak + profil), profil, purge RGPD. Base dédiée : clients_db.",
});

await migrer(fileURLToPath(new URL("../sql", import.meta.url)));
sante(app, "clients", { base: baseOk, bus: busOk });
routes(app);

// R7 : date du dernier séjour, tenue à jour par les événements de Réservation.
await abonner("clients.evenements", ["ReservationConfirmee", "ReservationAnnulee"], async (e) => {
  if (e.type === "ReservationConfirmee") await clientsRepo.enregistrerSejour(String(e.clientId), String(e.dateFin));
  else await clientsRepo.definirDernierSejour(String(e.clientId), (e.dernierSejourClient as string | null) ?? null);
});

// R7 : purge RGPD une fois par jour (remplace le pg_cron de Supabase de la V1).
const UN_JOUR = 24 * 3_600_000;
setInterval(() => {
  clientsRepo.purger().then(
    (n) => app.log.info(`[R7] purge RGPD : ${n} client(s) anonymisé(s)`),
    (e) => app.log.error(e, "[R7] purge RGPD échouée"),
  );
}, UN_JOUR).unref();

await demarrer(app, async () => {
  await fermerBus();
  await pool.end();
});
