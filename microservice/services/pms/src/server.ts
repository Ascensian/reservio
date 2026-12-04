/** Microservice PMS : planning partenaire, fermetures, arrivées / départs. */
import { fileURLToPath } from "node:url";
import { abonner, busOk, fermerBus } from "../../../shared/bus.ts";
import { baseOk, migrer, pool } from "../../../shared/db.ts";
import { creerService, demarrer, sante } from "../../../shared/http.ts";
import { routes } from "./controller.ts";
import { pmsRepo } from "./repository.ts";

const app = await creerService({
  nom: "pms",
  titre: "Réservio · PMS (Property Management System)",
  description: "Planning des séjours, fermetures de dates, arrivées / départs. Base dédiée : pms_db.",
});

await migrer(fileURLToPath(new URL("../sql", import.meta.url)));
sante(app, "pms", { base: baseOk, bus: busOk });
routes(app);

// Le planning est alimenté par les événements de Réservation.
await abonner("pms.evenements", ["ReservationConfirmee", "ReservationAnnulee"], async (e) => {
  if (e.type === "ReservationConfirmee")
    await pmsRepo.ajouterSejour({
      reservation_id: String(e.reservationId),
      offre_id: String(e.offreId),
      partenaire_id: String(e.partenaireId),
      client_id: String(e.clientId),
      offre_titre: String(e.offreTitre),
      date_debut: String(e.dateDebut),
      date_fin: String(e.dateFin),
      montant: Number(e.montantTotal),
    });
  else await pmsRepo.annulerSejour(String(e.reservationId));
});

await demarrer(app, async () => {
  await fermerBus();
  await pool.end();
});
