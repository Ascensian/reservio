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

async function notifier(e: ReservationConfirmee | ReservationAnnulee, sujet: string, corps: (nom: string) => string) {
  if (await envoisRepo.dejaTraite(e.id)) return; // event delivered twice
  let statut = "ENVOYE";
  try {
    const client = await clients.lireClient(e.clientId);
    if (!client) throw new Error(`client ${e.clientId} not found`);
    await deps.messagerie!.envoyer({ canal: "EMAIL", destinataire: client.email, sujet, corps: corps(client.nom) });
  } catch (err) {
    statut = "ECHEC";
    console.error(`[notifications] ${e.type} failed for ${e.clientId}`, err);
  }
  await envoisRepo.journaliser({
    destinataire_id: e.clientId, canal: "EMAIL", evenement_source: e.type, evenement_id: e.id, statut_envoi: statut,
  });
}

export function demarrerNotifications(d: { messagerie: MessageriePort }) {
  deps.messagerie = d.messagerie;

  eventBus.subscribe<ReservationConfirmee>("ReservationConfirmee", (e) =>
    notifier(
      e,
      `Votre réservation à ${e.ville} est confirmée`,
      (nom) =>
        `Bonjour ${nom},\n\nVotre réservation « ${e.offreTitre} » du ${e.dateDebut} au ${e.dateFin} est confirmée.\n` +
        `Montant payé : ${formatEuros(e.montantTotal)}.\nRéférence : ${e.reservationId}\n\nL'équipe Réservio`,
    ),
  );

  eventBus.subscribe<ReservationAnnulee>("ReservationAnnulee", (e) =>
    notifier(
      e,
      `Annulation de votre réservation « ${e.offreTitre} »`,
      (nom) =>
        `Bonjour ${nom},\n\nVotre réservation ${e.reservationId} est annulée.\n` +
        (e.etaitConfirmee
          ? `Remboursement : ${formatEuros(e.montantTotal - e.penalite)}` +
            (e.penalite > 0 ? ` (pénalité d'annulation tardive : ${formatEuros(e.penalite)}).` : ".")
          : "Vous n'avez rien à payer. Si un paiement avait été débité, il est remboursé.") +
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
