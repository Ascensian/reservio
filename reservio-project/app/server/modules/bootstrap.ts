/**
 * Composition root: the ONLY place that wires modules to ports, adapters and events.
 * Swap the simulated adapters for real ones here (Stripe, Brevo).
 */
import { demarrerCatalogue } from "./catalogue";
import { demarrerClients } from "./clients";
import { demarrerNotifications } from "./notifications";
import { messagerieConsole } from "./notifications/adapters/messagerie-console";
import { creerPaiementAdapter, demarrerPaiement } from "./paiement";
import { prestataireSimule } from "./paiement/adapters/prestataire-simule";
import { configurerReservation, demarrerReservation } from "./reservation";
import { singleton } from "./shared/kernel";

/** Idempotent: called by every API route and by instrumentation.ts. */
export function demarrerApplication() {
  singleton("bootstrap", () => {
    configurerReservation({ paiement: creerPaiementAdapter(prestataireSimule) });
    demarrerReservation(); // copy of the offers
    demarrerCatalogue(); // copy of the offers and of the booked nights, for the search
    demarrerPaiement(prestataireSimule); // R5: payout planned on ReservationConfirmee. R4: refund on ReservationAnnulee
    demarrerClients(); // R7: dernier_sejour_le updated on ReservationConfirmee
    demarrerNotifications({ messagerie: messagerieConsole });
    return true;
  });
}
