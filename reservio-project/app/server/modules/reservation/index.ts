/**
 * RÉSERVATION module (the core), public interface.
 *  - reads the offer from its own copy (reservation.offres), kept up to date by Partenaires' events
 *  - pays through PaiementPort (port)
 *  - publishes its events through an outbox, written by SQL triggers with the booking itself (events.ts)
 *
 * Business rules from message.txt:
 *  R1 one booking per offer and night (reservation.nuitees_bloquees, UNIQUE)
 *  R2 EN_ATTENTE expires 15 minutes after creation if unpaid
 *  R3 price copied and frozen at booking time
 *  R4 cancellation: 0 % penalty more than 48h before the start, 50 % within 48h
 */
import type { OffreEvenement } from "../partenaires";
import { eventBus } from "../shared/event-bus";
import {
  ajouterJours, aujourdhuiParis, ErreurMetier, exigerJour, exigerUuid, joursEntre,
} from "../shared/kernel";
import { livrerEvenements } from "../shared/outbox";
import { deps, offresRepo, reservationsRepo, type ReservationRow, type StatutReservation } from "./internal";
import type { PaiementPort, ResultatPaiement } from "./ports";

export type { PaiementPort, ResultatPaiement } from "./ports";
export type { NuiteesEvenement, ReservationAnnulee, ReservationConfirmee, ReservationExpiree } from "./events";
export type { StatutReservation };

/** Longest stay that can be booked at once (protects the night locks from abuse). */
export const DUREE_MAX_NUITS = 30;

export interface Reservation {
  id: string;
  clientId: string;
  offreId: string;
  dateDebut: string;
  dateFin: string;
  nuits: number;
  prixUnitaireFige: number;
  montantTotal: number;
  statut: StatutReservation;
  expireLe: string;
  annuleeLe: string | null;
  penaliteAnnulation: number;
  creeLe: string;
}

const versReservation = (r: ReservationRow): Reservation => ({
  id: r.id,
  clientId: r.client_id,
  offreId: r.offre_id,
  dateDebut: r.date_debut,
  dateFin: r.date_fin,
  nuits: joursEntre(r.date_debut, r.date_fin),
  prixUnitaireFige: Number(r.prix_unitaire_fige),
  montantTotal: Number(r.montant_total),
  statut: r.statut,
  expireLe: r.expire_le,
  annuleeLe: r.annulee_le,
  penaliteAnnulation: Number(r.penalite_annulation ?? 0),
  creeLe: r.cree_le,
});

export function configurerReservation(d: { paiement: PaiementPort }) {
  deps.paiement = d.paiement;
}

/** Keeps the local copy of the offers: a booking never depends on Catalogue or Partenaires being up. */
export function demarrerReservation() {
  for (const type of ["OffrePubliee", "OffreRetiree"] as const)
    eventBus.subscribe<OffreEvenement>(type, (e) => offresRepo.enregistrer(e));
}

function paiementPort(): PaiementPort {
  if (!deps.paiement) throw new Error("Réservation: PaiementPort is not configured (see modules/bootstrap.ts).");
  return deps.paiement;
}

async function exigerReservation(id: string): Promise<ReservationRow> {
  const r = await reservationsRepo.parId(exigerUuid(id, "reservationId"));
  if (!r) throw new ErreurMetier("RESERVATION_INTROUVABLE", "Réservation introuvable.", 404);
  return r;
}

export interface DemandeReservation {
  clientId: string;
  offreId: string;
  dateDebut: string;
  /** Required for HEBERGEMENT. Ignored for ACTIVITE (always dateDebut + 1 day). */
  dateFin?: string;
}

/** Step 1: creates an EN_ATTENTE booking and locks its nights for 15 minutes (R1, R2, R3). */
export async function creerReservation(d: DemandeReservation): Promise<Reservation> {
  const clientId = exigerUuid(d.clientId, "clientId");
  const offre = await offresRepo.parId(exigerUuid(d.offreId, "offreId"));
  if (!offre?.actif) throw new ErreurMetier("OFFRE_INDISPONIBLE", "Cette offre n'existe pas ou n'est plus active.", 404);

  const dateDebut = exigerJour(d.dateDebut, "dateDebut");
  if (dateDebut < aujourdhuiParis())
    throw new ErreurMetier("DATES_INVALIDES", "La date de début est déjà passée.");

  // An activity is booked for one day, locked like a night.
  const dateFin = offre.type_offre === "ACTIVITE" ? ajouterJours(dateDebut, 1) : exigerJour(d.dateFin, "dateFin");
  const nuits = joursEntre(dateDebut, dateFin);
  if (nuits < 1) throw new ErreurMetier("DATES_INVALIDES", "La date de fin doit être après la date de début.");
  if (nuits > DUREE_MAX_NUITS)
    throw new ErreurMetier("DATES_INVALIDES", `Une réservation couvre au maximum ${DUREE_MAX_NUITS} nuits.`);

  const row = await reservationsRepo.creer({ clientId, offreId: offre.id, dateDebut, dateFin, prixUnitaire: Number(offre.prix_nuit_ou_unite) });
  await livrerEvenements();
  return versReservation(row);
}

export interface ResultatPaiementReservation {
  reservation: Reservation;
  paiement: ResultatPaiement;
}

/**
 * Confirms a booking that has just been paid.
 * A technical error (timeout, lost connection) doesn't say whether the database confirmed it or not,
 * so we retry, then read the real status. We refund only when the booking is definitely lost.
 * If the database stays unreachable, we throw WITHOUT refunding: calling the payment again
 * resumes here, and the client isn't charged twice.
 */
async function confirmerApresPaiement(id: string, montant: number): Promise<ReservationRow> {
  try {
    return await reservationsRepo.confirmer(id);
  } catch (err) {
    if (!(err instanceof ErreurMetier)) {
      try {
        return await reservationsRepo.confirmer(id);
      } catch (err2) {
        if (!(err2 instanceof ErreurMetier)) throw err2;
      }
    }
  }
  // The database refused: either an earlier attempt already confirmed it, or it expired / was cancelled.
  const actuelle = await exigerReservation(id);
  if (actuelle.statut === "CONFIRMEE") return actuelle;
  await paiementPort().rembourser({ reservationId: id, montant });
  throw new ErreurMetier(
    "RESERVATION_NON_CONFIRMABLE",
    "La réservation a expiré ou a été annulée pendant le paiement. Le paiement est remboursé.",
    409,
  );
}

/**
 * Step 2: pays an EN_ATTENTE booking.
 * - success: CONFIRMEE (which writes ReservationConfirmee in the same transaction)
 * - failure: stays EN_ATTENTE, so the client can retry until it expires (R2)
 */
export async function payerReservation(id: string): Promise<ResultatPaiementReservation> {
  await reservationsRepo.expirer();
  const r = await exigerReservation(id);
  const port = paiementPort();
  const montant = Number(r.montant_total);
  if (r.statut === "EXPIREE") {
    // Paid, but the confirmation was interrupted until it expired: give the money back.
    await port.rembourser({ reservationId: r.id, montant });
    throw new ErreurMetier("RESERVATION_EXPIREE", "Le délai de paiement de 15 minutes est dépassé.", 409);
  }
  if (r.statut !== "EN_ATTENTE")
    throw new ErreurMetier("RESERVATION_NON_PAYABLE", `Réservation déjà ${r.statut.toLowerCase()}.`, 409);

  const paiement = await port.payer({ reservationId: r.id, montant });
  if (paiement.statut === "ECHEC") return { reservation: versReservation(r), paiement };

  const confirmee = await confirmerApresPaiement(r.id, montant);

  await livrerEvenements();
  return { reservation: versReservation(confirmee), paiement };
}

/** R4: cancels a booking. Paiement refunds it, minus the penalty, when it receives ReservationAnnulee. */
export async function annulerReservation(id: string): Promise<Reservation> {
  const annulee = await reservationsRepo.annuler(exigerUuid(id, "reservationId"));
  await livrerEvenements();
  return versReservation(annulee);
}

export async function lireReservation(id: string): Promise<Reservation> {
  await reservationsRepo.expirer();
  return versReservation(await exigerReservation(id));
}

export async function listerReservationsClient(clientId: string): Promise<Reservation[]> {
  await reservationsRepo.expirer();
  return (await reservationsRepo.parClient(exigerUuid(clientId, "clientId"))).map(versReservation);
}
