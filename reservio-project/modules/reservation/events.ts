import type { DomainEvent } from "../shared/event-bus";

/** Published by Réservation, consumed by Notifications (dashed arrow). */
export interface ReservationConfirmee extends DomainEvent {
  type: "ReservationConfirmee";
  reservationId: string;
  offreTitre: string;
  ville: string;
  contact: { nom: string; email: string };
  dateArrivee: string;
  dateDepart: string;
  nuits: number;
  voyageurs: number;
  montantCents: number;
}

/** Extension beyond the V1 diagram: lets Notifications tell the client about a cancellation. */
export interface ReservationAnnulee extends DomainEvent {
  type: "ReservationAnnulee";
  reservationId: string;
  offreTitre: string;
  contact: { nom: string; email: string };
  montantRembourseCents: number;
}
