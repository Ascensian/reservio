// Written by the triggers of 005_outbox_evenements.sql. Any change here must also be made there.
import type { DomainEvent } from "../shared/event-bus";

interface ReservationEvenement extends DomainEvent {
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

/** Published by Réservation once a booking is paid. */
export interface ReservationConfirmee extends ReservationEvenement {
  type: "ReservationConfirmee";
}

/** Published by Réservation when a booking is cancelled (extension of the V1 diagram). */
export interface ReservationAnnulee extends ReservationEvenement {
  type: "ReservationAnnulee";
  /** False if it was still waiting for its payment. */
  etaitConfirmee: boolean;
  /** R4: the part of montantTotal that isn't refunded. */
  penalite: number;
  /** R7: end date of the client's latest booking still CONFIRMEE, or null if none is left. */
  dernierSejourClient: string | null;
}

/** Published by Réservation when a booking wasn't paid within 15 minutes (R2). */
export interface ReservationExpiree extends ReservationEvenement {
  type: "ReservationExpiree";
}

/**
 * Availability of an offer, for the search by dates. `nuits` are YYYY-MM-DD.
 * NuiteesSynchronisees replaces the whole list.
 */
export interface NuiteesEvenement extends DomainEvent {
  type: "NuiteesBloquees" | "NuiteesLiberees" | "NuiteesSynchronisees";
  offreId: string;
  nuits: string[];
}
