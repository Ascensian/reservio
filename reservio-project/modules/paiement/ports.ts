/** Outgoing port toward the external payment provider (Stripe, PayPlug, ...). */
export interface PrestatairePaiementGateway {
  capturer(req: { montantCents: number; devise: "EUR"; reference: string; email: string }): Promise<
    { ok: true; referencePrestataire: string } | { ok: false; motif: string }
  >;
  rembourser(referencePrestataire: string, montantCents: number): Promise<void>;
}
