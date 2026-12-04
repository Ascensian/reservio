/**
 * Port OWNED by Réservation (dependency inversion): Réservation says what it needs,
 * the Paiement module provides the implementation ("PaiementPort" on the diagram).
 */
export type ResultatPaiement =
  | { statut: "SUCCES"; transactionId: string }
  | { statut: "ECHEC"; motif: string };

export interface PaiementPort {
  /** Idempotent: a booking that is already paid returns SUCCES again, without a second charge. */
  payer(demande: { reservationId: string; montant: number }): Promise<ResultatPaiement>;
  /**
   * Refunds the whole payment of a booking that could not be confirmed.
   * Idempotent: does nothing if there is no payment left to refund.
   */
  rembourser(demande: { reservationId: string; montant: number }): Promise<void>;
}
