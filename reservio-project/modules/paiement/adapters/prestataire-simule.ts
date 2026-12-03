import type { PrestatairePaiementGateway } from "../ports";

/** The simulated provider refuses any payment above this amount (to test the failure case). */
export const PLAFOND_SIMULE_EUROS = 3000;

/** Development adapter. Swap it for a Stripe adapter in modules/bootstrap.ts. */
export const prestataireSimule: PrestatairePaiementGateway = {
  nom: "SIMULE",
  async capturer({ montant }) {
    if (montant > PLAFOND_SIMULE_EUROS)
      return { ok: false, motif: `Paiement refusé : plafond de ${PLAFOND_SIMULE_EUROS} € dépassé (simulation).` };
    return { ok: true, referenceExterne: `pi_sim_${crypto.randomUUID().replace(/-/g, "")}` };
  },
  async rembourser(ref, montant) {
    console.info(`[prestataire-simulé] remboursement de ${montant} € sur ${ref}`);
  },
};
