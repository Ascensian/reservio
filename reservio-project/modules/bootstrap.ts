/**
 * Composition root: the ONLY place that wires modules to each other's ports and adapters.
 * Swap the simulated adapters for real ones here (Stripe, Brevo, Supabase repositories, ...).
 */
import * as clients from "./clients";
import { demarrerNotifications } from "./notifications";
import { messagerieConsole } from "./notifications/adapters/messagerie-console";
import { creerPaiementAdapter } from "./paiement";
import { prestataireSimule } from "./paiement/adapters/prestataire-simule";
import * as partenaires from "./partenaires";
import { configurerReservation } from "./reservation";
import { singleton } from "./shared/kernel";

function seed() {
  const p1 = partenaires.inscrirePartenaire({ raisonSociale: "Gîtes du Vercors", email: "contact@gites-vercors.example", siret: "12345678900011" });
  const p2 = partenaires.inscrirePartenaire({ raisonSociale: "Hôtel Les Embruns", email: "resa@embruns.example", siret: "98765432100022" });
  partenaires.publierOffre(p1.id, { titre: "Chalet familial avec vue", ville: "Villard-de-Lans", description: "Chalet 3 chambres, poêle à bois, départ des pistes à 5 min.", prixNuitCents: 14_000, capaciteMax: 6 });
  partenaires.publierOffre(p1.id, { titre: "Studio cosy au pied des pistes", ville: "Autrans", description: "Studio rénové, idéal pour un couple.", prixNuitCents: 6_500, capaciteMax: 2 });
  partenaires.publierOffre(p2.id, { titre: "Chambre vue mer", ville: "Saint-Malo", description: "Chambre double face à la mer, petit-déjeuner inclus.", prixNuitCents: 11_000, capaciteMax: 2 });
  clients.inscrireClient({ prenom: "Camille", nom: "Martin", email: "camille.martin@example.com" });
  clients.inscrireClient({ prenom: "Lucas", nom: "Bernard", email: "lucas.bernard@example.com" });
}

/** Idempotent: safe to call from every page and action. */
export function demarrerApplication() {
  singleton("bootstrap", () => {
    configurerReservation({ paiement: creerPaiementAdapter(prestataireSimule) });
    demarrerNotifications({ messagerie: messagerieConsole });
    seed();
    return true;
  });
}
