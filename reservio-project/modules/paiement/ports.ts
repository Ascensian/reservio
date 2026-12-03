/** Outgoing port toward the external payment provider (Stripe, Weero, ...). R6: no card data ever passes here. */
export interface PrestatairePaiementGateway {
  /** Stored in paiement.transactions.prestataire. */
  readonly nom: string;
  capturer(req: { montant: number; reference: string }): Promise<
    { ok: true; referenceExterne: string } | { ok: false; motif: string }
  >;
  rembourser(referenceExterne: string, montant: number): Promise<void>;
}
