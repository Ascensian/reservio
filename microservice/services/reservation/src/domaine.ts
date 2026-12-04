/**
 * Logique métier du microservice RÉSERVATION (le cœur).
 *  - lit l'offre chez Catalogue (HTTP synchrone, réseau privé)
 *  - vérifie la disponibilité chez le PMS (fermetures décidées par le partenaire)
 *  - paie via Paiement (HTTP synchrone : le client attend la réponse)
 *  - publie ReservationConfirmee / ReservationAnnulee (outbox -> RabbitMQ)
 */
import { appeler } from "../../../shared/appels.ts";
import {
  ajouterJours, arrondi2, aujourdhuiParis, ErreurMetier, exigerJour, joursEntre, variable,
} from "../../../shared/kernel.ts";
import type { Utilisateur } from "../../../shared/http.ts";
import { reservationsRepo, versReservation, type Reservation, type ReservationRow } from "./repository.ts";

const CATALOGUE = variable("CATALOGUE_URL", "http://catalogue:3000");
const PAIEMENT = variable("PAIEMENT_URL", "http://paiement:3000");
const PMS = variable("PMS_URL", "http://pms:3000");

/** Séjour le plus long réservable en une fois. */
export const DUREE_MAX_NUITS = 30;

interface Offre {
  id: string;
  partenaireId: string;
  type: "HEBERGEMENT" | "ACTIVITE";
  titre: string;
  ville: string;
  prix: number;
  reservable: boolean;
}

export type ResultatPaiement = { statut: "SUCCES"; transactionId: string } | { statut: "ECHEC"; motif: string };

async function exigerReservation(id: string, u?: Utilisateur): Promise<ReservationRow> {
  const r = await reservationsRepo.parId(id);
  if (!r) throw new ErreurMetier("RESERVATION_INTROUVABLE", "Réservation introuvable.", 404);
  if (u && r.client_id !== u.id && !u.roles.includes("admin"))
    throw new ErreurMetier("ACCES_INTERDIT", "Cette réservation appartient à un autre client.", 403);
  return r;
}

const rembourser = (reservationId: string, montantRembourse: number, penalite: number) =>
  appeler<{ etaitPayee: boolean }>("paiement", PAIEMENT, "/internal/remboursements", {
    method: "POST",
    corps: { reservationId, montantRembourse, penalite },
  });

/** Étape 1 : réservation EN_ATTENTE, nuits verrouillées 15 minutes (R1, R2, R3). */
export async function creerReservation(u: Utilisateur, d: { offreId: string; dateDebut: string; dateFin?: string }): Promise<Reservation> {
  const offre = await appeler<Offre>("catalogue", CATALOGUE, `/offres/${d.offreId}`).catch((e) => {
    if (e instanceof ErreurMetier && e.status === 404) return null;
    throw e;
  });
  if (!offre?.reservable) throw new ErreurMetier("OFFRE_INDISPONIBLE", "Cette offre n'existe pas ou n'est plus active.", 404);

  const dateDebut = exigerJour(d.dateDebut, "dateDebut");
  if (dateDebut < aujourdhuiParis()) throw new ErreurMetier("DATES_INVALIDES", "La date de début est déjà passée.");
  // Une activité se réserve pour une journée, verrouillée comme une nuit.
  const dateFin = offre.type === "ACTIVITE" ? ajouterJours(dateDebut, 1) : exigerJour(d.dateFin, "dateFin");
  const nuits = joursEntre(dateDebut, dateFin);
  if (nuits < 1) throw new ErreurMetier("DATES_INVALIDES", "La date de fin doit être après la date de début.");
  if (nuits > DUREE_MAX_NUITS)
    throw new ErreurMetier("DATES_INVALIDES", `Une réservation couvre au maximum ${DUREE_MAX_NUITS} nuits.`);

  // PMS : le partenaire a peut-être fermé ces dates (travaux, usage personnel…).
  const dispo = await appeler<{ disponible: boolean; motif?: string }>(
    "pms", PMS, `/internal/disponibilite?offreId=${offre.id}&dateDebut=${dateDebut}&dateFin=${dateFin}`,
  );
  if (!dispo.disponible)
    throw new ErreurMetier("DATES_INDISPONIBLES", `Le partenaire a fermé ces dates${dispo.motif ? ` (${dispo.motif})` : ""}.`, 409);

  const row = await reservationsRepo.creer({
    clientId: u.id, offreId: offre.id, partenaireId: offre.partenaireId, titre: offre.titre, ville: offre.ville,
    type: offre.type, dateDebut, dateFin, prixUnitaire: offre.prix,
  });
  return versReservation(row);
}

const evenementConfirmee = (r: ReservationRow) => ({
  reservationId: r.id,
  clientId: r.client_id,
  offreId: r.offre_id,
  partenaireId: r.partenaire_id,
  offreTitre: r.offre_titre,
  ville: r.offre_ville,
  dateDebut: r.date_debut,
  dateFin: r.date_fin,
  montantTotal: r.montant_total,
});

/**
 * Confirme une réservation qui vient d'être payée.
 * Une erreur technique ne dit pas si la base a confirmé ou non : on relit le statut réel
 * et on ne rembourse que si la réservation est perdue (expirée ou annulée entre-temps).
 */
async function confirmerApresPaiement(id: string, montant: number): Promise<ReservationRow> {
  try {
    return await reservationsRepo.confirmer(id, evenementConfirmee);
  } catch (err) {
    const actuelle = await exigerReservation(id);
    if (actuelle.statut === "CONFIRMEE") return actuelle;
    if (!(err instanceof ErreurMetier)) throw err; // base injoignable : on ne rembourse pas à l'aveugle
    await rembourser(id, montant, 0);
    throw new ErreurMetier(
      "RESERVATION_NON_CONFIRMABLE",
      "La réservation a expiré ou a été annulée pendant le paiement. Le paiement est remboursé.",
      409,
    );
  }
}

/**
 * Étape 2 : paiement.
 * - succès : CONFIRMEE + événement ReservationConfirmee
 * - refus  : reste EN_ATTENTE (HTTP 402), le client peut réessayer jusqu'à l'expiration (R2)
 */
export async function payerReservation(u: Utilisateur, id: string): Promise<{ reservation: Reservation; paiement: ResultatPaiement }> {
  await reservationsRepo.expirer();
  const r = await exigerReservation(id, u);
  if (r.statut === "EXPIREE") {
    // Payée mais confirmation interrompue jusqu'à l'expiration : on rend l'argent (sans effet si rien n'a été payé).
    await rembourser(r.id, r.montant_total, 0);
    throw new ErreurMetier("RESERVATION_EXPIREE", "Le délai de paiement de 15 minutes est dépassé.", 409);
  }
  if (r.statut !== "EN_ATTENTE")
    throw new ErreurMetier("RESERVATION_NON_PAYABLE", `Réservation déjà ${r.statut.toLowerCase()}.`, 409);

  const paiement = await appeler<ResultatPaiement>("paiement", PAIEMENT, "/internal/paiements", {
    method: "POST",
    corps: { reservationId: r.id, montant: r.montant_total },
    timeoutMs: 15_000,
  });
  if (paiement.statut === "ECHEC") return { reservation: versReservation(r), paiement };

  const confirmee = await confirmerApresPaiement(r.id, r.montant_total);
  return { reservation: versReservation(confirmee), paiement };
}

/**
 * R4 : annulation. L'événement ReservationAnnulee est écrit dans la même transaction ;
 * Paiement le reçoit et rembourse (montant total moins la pénalité), PMS libère le planning,
 * Notifications prévient le client, Clients recalcule le dernier séjour (R7).
 */
export async function annulerReservation(u: Utilisateur, id: string): Promise<Reservation> {
  const avant = await exigerReservation(id, u);
  const etaitPayee = avant.statut === "CONFIRMEE";
  const apres = await reservationsRepo.annuler(avant.id, (r, dernierSejourClient) => ({
    reservationId: r.id,
    clientId: r.client_id,
    partenaireId: r.partenaire_id,
    offreId: r.offre_id,
    offreTitre: r.offre_titre,
    etaitPayee,
    montantTotal: r.montant_total,
    penalite: r.penalite_annulation,
    montantRembourse: etaitPayee ? arrondi2(r.montant_total - r.penalite_annulation) : 0,
    dernierSejourClient,
  }));
  return versReservation(apres);
}

export async function lireReservation(u: Utilisateur, id: string): Promise<Reservation> {
  await reservationsRepo.expirer();
  return versReservation(await exigerReservation(id, u));
}

export async function listerReservationsClient(clientId: string): Promise<Reservation[]> {
  await reservationsRepo.expirer();
  return (await reservationsRepo.parClient(clientId)).map(versReservation);
}
