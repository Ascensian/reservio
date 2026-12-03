/**
 * NOTIFICATIONS module, public interface.
 * Listens to Réservation's events, reads the client's contact details from Clients,
 * sends through the messaging service (Brevo) and logs every send in notifications.historique_envois.
 */
import * as clients from "../clients";
import type { ReservationAnnulee, ReservationConfirmee } from "../reservation";
import { eventBus } from "../shared/event-bus";
import { exigerUuid, formatEuros } from "../shared/kernel";
import { deps, envoisRepo } from "./internal";
import type { MessageriePort } from "./ports";

export type { MessageriePort };

async function notifier(clientId: string, evenement: string, sujet: (nom: string) => string, corps: (nom: string) => string) {
  let statut = "ENVOYE";
  try {
    const client = await clients.lireClient(clientId);
    if (!client) throw new Error(`client ${clientId} not found`);
    await deps.messagerie!.envoyer({ canal: "EMAIL", destinataire: client.email, sujet: sujet(client.nom), corps: corps(client.nom) });
  } catch (err) {
    statut = "ECHEC";
    console.error(`[notifications] ${evenement} failed for ${clientId}`, err);
  }
  await envoisRepo.journaliser({ destinataire_id: clientId, canal: "EMAIL", evenement_source: evenement, statut_envoi: statut });
}

export function demarrerNotifications(d: { messagerie: MessageriePort }) {
  deps.messagerie = d.messagerie;

  eventBus.subscribe<ReservationConfirmee>("ReservationConfirmee", (e) =>
    notifier(
      e.clientId,
      e.type,
      () => `Votre réservation à ${e.ville} est confirmée`,
      (nom) =>
        `Bonjour ${nom},\n\nVotre réservation « ${e.offreTitre} » du ${e.dateDebut} au ${e.dateFin} est confirmée.\n` +
        `Montant payé : ${formatEuros(e.montantTotal)}.\nRéférence : ${e.reservationId}\n\nL'équipe Réservio`,
    ),
  );

  eventBus.subscribe<ReservationAnnulee>("ReservationAnnulee", (e) =>
    notifier(
      e.clientId,
      e.type,
      () => `Annulation de votre réservation « ${e.offreTitre} »`,
      (nom) =>
        `Bonjour ${nom},\n\nVotre réservation ${e.reservationId} est annulée.\n` +
        (e.etaitPayee
          ? `Remboursement : ${formatEuros(e.montantRembourse)}` +
            (e.penalite > 0 ? ` (pénalité d'annulation tardive : ${formatEuros(e.penalite)}).` : ".")
          : "Aucun paiement n'avait été effectué.") +
        `\n\nL'équipe Réservio`,
    ),
  );
}

export interface Envoi {
  id: string;
  canal: "EMAIL" | "SMS";
  evenementSource: string;
  statutEnvoi: string;
  creeLe: string;
}

export async function listerEnvois(destinataireId: string): Promise<Envoi[]> {
  return (await envoisRepo.parDestinataire(exigerUuid(destinataireId, "clientId"))).map((e) => ({
    id: e.id,
    canal: e.canal,
    evenementSource: e.evenement_source,
    statutEnvoi: e.statut_envoi,
    creeLe: e.cree_le,
  }));
}
