/** Microservice PAIEMENT : encaissement, remboursements (R4), reversements partenaires (R5), R6. */
import { fileURLToPath } from "node:url";
import { abonner, busOk, fermerBus } from "../../../shared/bus.ts";
import { baseOk, migrer, pool } from "../../../shared/db.ts";
import { creerService, demarrer, sante } from "../../../shared/http.ts";
import { routes } from "./controller.ts";
import { planifierReversement, rembourser } from "./domaine.ts";

const app = await creerService({
  nom: "paiement",
  titre: "Réservio · Paiements",
  description: "Transactions, remboursements et reversements partenaires. Base dédiée : paiement_db.",
});

await migrer(fileURLToPath(new URL("../sql", import.meta.url)));
sante(app, "paiement", { base: baseOk, bus: busOk });
routes(app);

await abonner("paiement.evenements", ["ReservationConfirmee", "ReservationAnnulee"], async (e) => {
  if (e.type === "ReservationConfirmee") {
    await planifierReversement({
      reservationId: String(e.reservationId),
      partenaireId: String(e.partenaireId),
      montantTotal: Number(e.montantTotal),
      dateFin: String(e.dateFin),
    });
  } else {
    // R4 : remboursement du montant total moins la pénalité (sans effet si rien n'a été payé).
    const penalite = Number(e.penalite ?? 0);
    await rembourser(String(e.reservationId), Math.max(0, Number(e.montantTotal) - penalite), penalite);
  }
});

await demarrer(app, async () => {
  await fermerBus();
  await pool.end();
});
