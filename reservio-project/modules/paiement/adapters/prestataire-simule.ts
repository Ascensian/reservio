import { newId } from "../../shared/kernel";
import type { PrestatairePaiementGateway } from "../ports";

/** Seuil au-delà duquel le prestataire simulé refuse le paiement (pour tester le cas d'échec). */
export const PLAFOND_SIMULE_CENTS = 300_000;

/**
 * Simulated provider for development and demos.
 * Replace it with a real adapter (e.g. Stripe) without touching the domain.
 */
export const prestataireSimule: PrestatairePaiementGateway = {
  async capturer({ montantCents }) {
    if (montantCents > PLAFOND_SIMULE_CENTS) return { ok: false, motif: "Plafond de la carte dépassé (simulation)." };
    return { ok: true, referencePrestataire: newId("psp") };
  },
  async rembourser(ref, montantCents) {
    console.info(`[prestataire-simulé] remboursement ${montantCents} cts sur ${ref}`);
  },
};
