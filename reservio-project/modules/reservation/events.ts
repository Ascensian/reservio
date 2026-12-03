import type { DomainEvent } from "../shared/event-bus";

/** Published by Réservation once a booking is paid. */
export interface ReservationConfirmee extends DomainEvent {
  type: "ReservationConfirmee";
  reservationId: string;
  clientId: string;
  offreId: string;
  partenaireId: string;
  offreTitre: string;
  ville: string;
  dateDebut: string;
  dateFin: string;
  montantTotal: number;
}

/** Published by Réservation when a booking is cancelled (extension of the V1 diagram). */
export interface ReservationAnnulee extends DomainEvent {
  type: "ReservationAnnulee";
  reservationId: string;
  clientId: string;
  offreTitre: string;
  etaitPayee: boolean;
  penalite: number;
  montantRembourse: number;
  /** R7: end date of the client's latest booking still CONFIRMEE, or null if none is left. */
  dernierSejourClient: string | null;
}
