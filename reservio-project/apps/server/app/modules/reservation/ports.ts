/**
 * Port OWNED by Réservation (dependency inversion): Réservation says what it needs,
 * the Paiement module provides the implementation ("PaiementPort" on the diagram).
 */
import type { ResultatPaiement } from "@reservio/contracts";

export type { ResultatPaiement } from "@reservio/contracts";

export interface PaiementPort {
  /** Idempotent: a booking that is already paid returns SUCCES again, without a second charge. */
  payer(demande: { reservationId: string; montant: number }): Promise<ResultatPaiement>;
  /**
   * Cancellation (R4): if the booking was paid, refunds `montantRembourse` to the client
   * and keeps `penalite` (on which the partner is still paid, R5).
   * Returns false, and does nothing, if there is no payment left to refund.
   */
  annuler(demande: { reservationId: string; montantRembourse: number; penalite: number }): Promise<boolean>;
}
