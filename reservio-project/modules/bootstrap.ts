/**
 * Composition root: the ONLY place that wires modules to ports, adapters and events.
 * Swap the simulated adapters for real ones here (Stripe, Brevo).
 */
import { demarrerClients } from "./clients";
import { demarrerNotifications } from "./notifications";
import { messagerieConsole } from "./notifications/adapters/messagerie-console";
import { creerPaiementAdapter, demarrerPaiement } from "./paiement";
import { prestataireSimule } from "./paiement/adapters/prestataire-simule";
import { configurerReservation } from "./reservation";
import { singleton } from "./shared/kernel";

/** Idempotent: called by every API route. */
export function demarrerApplication() {
  singleton("bootstrap", () => {
    configurerReservation({ paiement: creerPaiementAdapter(prestataireSimule) });
    demarrerPaiement(); // R5: payout planned on ReservationConfirmee
    demarrerClients(); // R7: dernier_sejour_le updated on ReservationConfirmee
    demarrerNotifications({ messagerie: messagerieConsole });
    return true;
  });
}
