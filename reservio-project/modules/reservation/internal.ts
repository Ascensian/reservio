// INTERNAL to the Réservation module.
import { singleton } from "../shared/kernel";
import type { PaiementPort } from "./ports";

export type StatutReservation = "EN_ATTENTE_PAIEMENT" | "CONFIRMEE" | "PAIEMENT_REFUSE" | "ANNULEE";

export interface ReservationRecord {
  id: string;
  clientId: string;
  contact: { nom: string; email: string };
  offreId: string;
  /** Copied at booking time: later edits to the offer don't change a past booking. */
  offreTitre: string;
  ville: string;
  prixNuitCents: number;
  dateArrivee: string; // YYYY-MM-DD
  dateDepart: string; // YYYY-MM-DD
  nuits: number;
  voyageurs: number;
  montantCents: number;
  statut: StatutReservation;
  transactionId?: string;
  motifRefus?: string;
  creeLe: string;
  annuleeLe?: string;
}

export const reservationsTable = singleton("reservation.reservations", () => new Map<string, ReservationRecord>());

export const deps = singleton("reservation.deps", () => ({ paiement: null as PaiementPort | null }));
