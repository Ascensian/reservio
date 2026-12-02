/**
 * Ports OWNED by Réservation (dependency inversion).
 * Réservation says what it needs; the Paiement module provides the implementation.
 */
export interface DemandePaiement {
  reservationId: string;
  montantCents: number;
  devise: "EUR";
  payeurEmail: string;
}

export type ResultatPaiement =
  | { statut: "ACCEPTE"; transactionId: string }
  | { statut: "REFUSE"; motif: string };

export interface PaiementPort {
  payer(demande: DemandePaiement): Promise<ResultatPaiement>;
  rembourser(transactionId: string, montantCents: number): Promise<void>;
}
