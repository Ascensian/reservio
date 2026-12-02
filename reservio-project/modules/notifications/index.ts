/**
 * NOTIFICATIONS module, public interface.
 * Listens to Réservation's events and sends messages through the external messaging service.
 */
import type { ReservationAnnulee, ReservationConfirmee } from "../reservation";
import { eventBus } from "../shared/event-bus";
import { formatEuros, newId, nowIso } from "../shared/kernel";
import { deps, notificationsTable, type NotificationRecord } from "./internal";
import type { MessageriePort } from "./ports";

export type { MessageriePort };
export type Notification = Readonly<NotificationRecord>;

async function envoyer(evenement: string, destinataire: string, sujet: string, corps: string) {
  const n: NotificationRecord = {
    id: newId("ntf"), evenement, canal: "EMAIL", destinataire, sujet, corps, statut: "ECHEC", creeLe: nowIso(),
  };
  notificationsTable.set(n.id, n);
  try {
    const { messageId } = await deps.messagerie!.envoyer({ destinataire, sujet, corps });
    n.statut = "ENVOYEE";
    n.messageId = messageId;
  } catch (err) {
    n.erreur = err instanceof Error ? err.message : String(err);
  }
}

/** Subscribes the module to the events it handles. Call it once at startup. */
export function demarrerNotifications(d: { messagerie: MessageriePort }) {
  deps.messagerie = d.messagerie;

  eventBus.subscribe<ReservationConfirmee>("ReservationConfirmee", (e) =>
    envoyer(
      e.type,
      e.contact.email,
      `Votre séjour à ${e.ville} est confirmé`,
      `Bonjour ${e.contact.nom},\n\nVotre réservation ${e.reservationId} pour « ${e.offreTitre} » ` +
        `du ${e.dateArrivee} au ${e.dateDepart} (${e.nuits} nuit(s), ${e.voyageurs} voyageur(s)) est confirmée.\n` +
        `Montant payé : ${formatEuros(e.montantCents)}.\n\nL'équipe Réservio`,
    ),
  );

  eventBus.subscribe<ReservationAnnulee>("ReservationAnnulee", (e) =>
    envoyer(
      e.type,
      e.contact.email,
      `Annulation de votre réservation ${e.reservationId}`,
      `Bonjour ${e.contact.nom},\n\nVotre réservation pour « ${e.offreTitre} » est annulée. ` +
        (e.montantRembourseCents > 0
          ? `Un remboursement de ${formatEuros(e.montantRembourseCents)} est en cours.`
          : `Annulation tardive : aucun remboursement selon nos conditions.`) +
        `\n\nL'équipe Réservio`,
    ),
  );
}

export function listerNotifications(): Notification[] {
  return [...notificationsTable.values()]
    .sort((a, b) => b.creeLe.localeCompare(a.creeLe))
    .map((n) => ({ ...n }));
}
