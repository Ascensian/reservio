/**
 * Microservice NOTIFICATIONS : écoute les événements de Réservation, lit l'email du client
 * chez Clients (HTTP, réseau privé), envoie (Brevo, simulé) et journalise chaque envoi.
 * Un échec d'envoi ne bloque jamais la réservation (traitement asynchrone).
 */
import { fileURLToPath } from "node:url";
import { appeler } from "../../../shared/appels.ts";
import { abonner, busOk, fermerBus, type Evenement } from "../../../shared/bus.ts";
import { baseOk, migrer, pool } from "../../../shared/db.ts";
import { creerService, demarrer, sante } from "../../../shared/http.ts";
import { formatEuros, variable } from "../../../shared/kernel.ts";
import { routes } from "./controller.ts";
import { envoisRepo } from "./repository.ts";

const CLIENTS = variable("CLIENTS_URL", "http://clients:3000");

/** Port vers la messagerie externe (Brevo). Adaptateur de développement : la console. */
const messagerie = {
  async envoyer(m: { destinataire: string; sujet: string; corps: string }) {
    console.info(`[messagerie EMAIL] -> ${m.destinataire} : ${m.sujet}\n${m.corps}`);
  },
};

function message(e: Evenement, nom: string): { sujet: string; corps: string } {
  if (e.type === "ReservationConfirmee")
    return {
      sujet: `Votre réservation à ${e.ville} est confirmée`,
      corps:
        `Bonjour ${nom},\n\nVotre réservation « ${e.offreTitre} » du ${e.dateDebut} au ${e.dateFin} est confirmée.\n` +
        `Montant payé : ${formatEuros(Number(e.montantTotal))}.\nRéférence : ${e.reservationId}\n\nL'équipe Réservio`,
    };
  const penalite = Number(e.penalite ?? 0);
  return {
    sujet: `Annulation de votre réservation « ${e.offreTitre} »`,
    corps:
      `Bonjour ${nom},\n\nVotre réservation ${e.reservationId} est annulée.\n` +
      (e.etaitPayee
        ? `Remboursement : ${formatEuros(Number(e.montantRembourse))}` +
          (penalite > 0 ? ` (pénalité d'annulation tardive : ${formatEuros(penalite)}).` : ".")
        : "Aucun paiement n'avait été effectué.") +
      "\n\nL'équipe Réservio",
  };
}

async function notifier(e: Evenement) {
  const clientId = String(e.clientId);
  if (await envoisRepo.dejaEnvoye(e.id, clientId)) return; // événement rejoué : déjà envoyé
  let statut = "ENVOYE";
  let sujet = e.type;
  try {
    const client = await appeler<{ email: string; nom: string }>("clients", CLIENTS, `/internal/clients/${clientId}`);
    const m = message(e, client.nom);
    sujet = m.sujet;
    await messagerie.envoyer({ destinataire: client.email, ...m });
  } catch (err) {
    statut = "ECHEC";
    console.error(`[notifications] ${e.type} : envoi échoué pour ${clientId}`, err);
  }
  await envoisRepo.journaliser({ destinataireId: clientId, evenementSource: e.type, evenementId: e.id, sujet, statut });
}

const app = await creerService({
  nom: "notifications",
  titre: "Réservio · Notifications",
  description: "Emails de confirmation et d'annulation, historique des envois. Base dédiée : notifications_db.",
});

await migrer(fileURLToPath(new URL("../sql", import.meta.url)));
sante(app, "notifications", { base: baseOk, bus: busOk });
routes(app);
await abonner("notifications.evenements", ["ReservationConfirmee", "ReservationAnnulee"], notifier);

await demarrer(app, async () => {
  await fermerBus();
  await pool.end();
});
