/**
 * RÉSERVATION module (the core), public interface.
 *  - reads the offer from Catalogue (interface call)
 *  - pays through PaiementPort (port)
 *  - publishes ReservationConfirmee (event)
 */
import * as catalogue from "../catalogue";
import { eventBus } from "../shared/event-bus";
import { ErreurMetier, newId, nowIso } from "../shared/kernel";
import type { ReservationAnnulee, ReservationConfirmee } from "./events";
import { deps, reservationsTable, type ReservationRecord, type StatutReservation } from "./internal";
import type { PaiementPort } from "./ports";

export type { PaiementPort, DemandePaiement, ResultatPaiement } from "./ports";
export type { ReservationConfirmee, ReservationAnnulee } from "./events";
export type { StatutReservation };
export type Reservation = Readonly<ReservationRecord>;

export const DUREE_MAX_NUITS = 30;
/** Full refund if cancelled at least this many days before arrival. */
export const DELAI_ANNULATION_GRATUITE_JOURS = 7;

const JOUR_MS = 86_400_000;
const parseJour = (iso: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(Date.parse(iso)))
    throw new ErreurMetier(`Date invalide : ${iso}`);
  return Date.parse(`${iso}T00:00:00Z`);
};
const aujourdhui = () => Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);

/** First arrival date the booking rules accept (today), as YYYY-MM-DD. */
export function premiereDateArrivee(): string {
  return new Date().toISOString().slice(0, 10);
}

export function configurerReservation(d: { paiement: PaiementPort }) {
  deps.paiement = d.paiement;
}

export interface CommandeReservation {
  clientId: string;
  contact: { nom: string; email: string };
  offreId: string;
  dateArrivee: string;
  dateDepart: string;
  voyageurs: number;
}

export async function reserver(cmd: CommandeReservation): Promise<Reservation> {
  if (!deps.paiement) throw new Error("Réservation : PaiementPort non configuré.");

  // 1. Read the offer through Catalogue's interface.
  const offre = catalogue.lireOffre(cmd.offreId);
  if (!offre) throw new ErreurMetier("Cette offre n'existe pas ou n'est plus disponible.");

  // 2. Business rules.
  const arrivee = parseJour(cmd.dateArrivee);
  const depart = parseJour(cmd.dateDepart);
  if (arrivee < aujourdhui()) throw new ErreurMetier("La date d'arrivée est déjà passée.");
  const nuits = Math.round((depart - arrivee) / JOUR_MS);
  if (nuits < 1) throw new ErreurMetier("Le départ doit être au moins un jour après l'arrivée.");
  if (nuits > DUREE_MAX_NUITS) throw new ErreurMetier(`Un séjour dure au maximum ${DUREE_MAX_NUITS} nuits.`);
  if (!Number.isInteger(cmd.voyageurs) || cmd.voyageurs < 1)
    throw new ErreurMetier("Il faut au moins un voyageur.");
  if (cmd.voyageurs > offre.capaciteMax)
    throw new ErreurMetier(`Cette offre accueille au maximum ${offre.capaciteMax} voyageurs.`);

  // 3. Availability: the whole place is booked, so no overlap with another active booking.
  const chevauche = [...reservationsTable.values()].some(
    (r) =>
      r.offreId === offre.id &&
      (r.statut === "CONFIRMEE" || r.statut === "EN_ATTENTE_PAIEMENT") &&
      parseJour(r.dateArrivee) < depart &&
      arrivee < parseJour(r.dateDepart),
  );
  if (chevauche) throw new ErreurMetier("Ces dates ne sont plus disponibles pour cette offre.");

  const reservation: ReservationRecord = {
    id: newId("res"),
    clientId: cmd.clientId,
    contact: cmd.contact,
    offreId: offre.id,
    offreTitre: offre.titre,
    ville: offre.ville,
    prixNuitCents: offre.prixNuitCents,
    dateArrivee: cmd.dateArrivee,
    dateDepart: cmd.dateDepart,
    nuits,
    voyageurs: cmd.voyageurs,
    montantCents: nuits * offre.prixNuitCents,
    statut: "EN_ATTENTE_PAIEMENT",
    creeLe: nowIso(),
  };
  reservationsTable.set(reservation.id, reservation);

  // 4. Pay through the port.
  const resultat = await deps.paiement.payer({
    reservationId: reservation.id,
    montantCents: reservation.montantCents,
    devise: "EUR",
    payeurEmail: cmd.contact.email,
  });

  if (resultat.statut === "REFUSE") {
    reservation.statut = "PAIEMENT_REFUSE";
    reservation.motifRefus = resultat.motif;
    return { ...reservation };
  }

  reservation.statut = "CONFIRMEE";
  reservation.transactionId = resultat.transactionId;

  // 5. Publish the event (Notifications listens to it).
  const event: ReservationConfirmee = {
    type: "ReservationConfirmee",
    occurredAt: nowIso(),
    reservationId: reservation.id,
    offreTitre: reservation.offreTitre,
    ville: reservation.ville,
    contact: reservation.contact,
    dateArrivee: reservation.dateArrivee,
    dateDepart: reservation.dateDepart,
    nuits: reservation.nuits,
    voyageurs: reservation.voyageurs,
    montantCents: reservation.montantCents,
  };
  await eventBus.publish(event);

  return { ...reservation };
}

export async function annuler(reservationId: string): Promise<Reservation> {
  if (!deps.paiement) throw new Error("Réservation : PaiementPort non configuré.");
  const r = reservationsTable.get(reservationId);
  if (!r) throw new ErreurMetier("Réservation introuvable.");
  if (r.statut !== "CONFIRMEE") throw new ErreurMetier("Seule une réservation confirmée peut être annulée.");

  const joursAvantArrivee = (parseJour(r.dateArrivee) - aujourdhui()) / JOUR_MS;
  if (joursAvantArrivee < 0) throw new ErreurMetier("Le séjour a déjà commencé.");
  const rembourse = joursAvantArrivee >= DELAI_ANNULATION_GRATUITE_JOURS ? r.montantCents : 0;

  if (rembourse > 0 && r.transactionId) await deps.paiement.rembourser(r.transactionId, rembourse);
  r.statut = "ANNULEE";
  r.annuleeLe = nowIso();

  const event: ReservationAnnulee = {
    type: "ReservationAnnulee",
    occurredAt: nowIso(),
    reservationId: r.id,
    offreTitre: r.offreTitre,
    contact: r.contact,
    montantRembourseCents: rembourse,
  };
  await eventBus.publish(event);
  return { ...r };
}

export function listerReservations(filtre: { clientId?: string } = {}): Reservation[] {
  return [...reservationsTable.values()]
    .filter((r) => !filtre.clientId || r.clientId === filtre.clientId)
    .sort((a, b) => b.creeLe.localeCompare(a.creeLe))
    .map((r) => ({ ...r }));
}
