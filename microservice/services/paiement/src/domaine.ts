/**
 * Logique métier du microservice PAIEMENT.
 *  - encaisse via le prestataire de paiement (simulé ; Stripe à brancher) : R6, aucune donnée de carte
 *  - rembourse en cas d'annulation (R4) et recalcule le reversement du partenaire (R5)
 *  - planifie le reversement partenaire à la confirmation : commission, virement à fin du séjour + 2 jours (R5)
 */
import { randomUUID } from "node:crypto";
import { appeler } from "../../../shared/appels.ts";
import { ajouterJours, arrondi2, ErreurMetier, variable } from "../../../shared/kernel.ts";
import { reversementsRepo, transactionsRepo } from "./repository.ts";

const PARTENAIRES = variable("PARTENAIRES_URL", "http://partenaires:3000");

/** Port vers le prestataire de paiement externe. */
interface PrestatairePaiement {
  readonly nom: string;
  capturer(req: { montant: number; reference: string }): Promise<{ ok: true; referenceExterne: string } | { ok: false; motif: string }>;
  rembourser(referenceExterne: string, montant: number): Promise<void>;
}

/** Le prestataire simulé refuse tout paiement au-dessus de ce montant (pour tester le refus, HTTP 402). */
export const PLAFOND_SIMULE_EUROS = 3000;

const prestataireSimule: PrestatairePaiement = {
  nom: "SIMULE",
  async capturer({ montant }) {
    if (montant > PLAFOND_SIMULE_EUROS)
      return { ok: false, motif: `Paiement refusé : plafond de ${PLAFOND_SIMULE_EUROS} € dépassé (simulation).` };
    return { ok: true, referenceExterne: `pi_sim_${randomUUID().replace(/-/g, "")}` };
  },
  async rembourser(ref, montant) {
    console.info(`[prestataire-simulé] remboursement de ${montant} € sur ${ref}`);
  },
};

const psp: PrestatairePaiement = prestataireSimule;

export type ResultatPaiement = { statut: "SUCCES"; transactionId: string } | { statut: "ECHEC"; motif: string };

/** Idempotent : une réservation déjà payée renvoie SUCCES sans second débit. */
export async function payer(reservationId: string, montant: number): Promise<ResultatPaiement> {
  const existante = await transactionsRepo.parReservation(reservationId);
  if (existante?.statut === "SUCCES") return { statut: "SUCCES", transactionId: existante.id };
  if (existante?.statut === "REMBOURSE")
    throw new ErreurMetier("DEJA_REMBOURSEE", "Le paiement de cette réservation a déjà été remboursé.", 409);
  if (existante?.statut === "EN_COURS")
    throw new ErreurMetier("PAIEMENT_EN_COURS", "Un paiement est déjà en cours pour cette réservation.", 409);

  // Une tentative en échec est réutilisée (reservation_id est UNIQUE).
  const tx = existante
    ? await transactionsRepo.reprendre(existante.id, montant, psp.nom)
    : await transactionsRepo.inserer({ reservationId, prestataire: psp.nom, montant });
  if (!tx) throw new ErreurMetier("PAIEMENT_EN_COURS", "Un paiement est déjà en cours pour cette réservation.", 409);

  try {
    const res = await psp.capturer({ montant, reference: reservationId });
    if (!res.ok) {
      await transactionsRepo.maj(tx.id, "ECHEC");
      return { statut: "ECHEC", motif: res.motif };
    }
    await transactionsRepo.maj(tx.id, "SUCCES", res.referenceExterne);
    return { statut: "SUCCES", transactionId: tx.id };
  } catch (err) {
    await transactionsRepo.maj(tx.id, "ECHEC");
    throw err;
  }
}

/**
 * Remboursement (R4) : rend `montantRembourse` au client et garde `penalite`,
 * sur laquelle le partenaire touche encore sa part (R5). Renvoie false si rien n'avait été payé.
 */
export async function rembourser(reservationId: string, montantRembourse: number, penalite: number): Promise<boolean> {
  const tx = await transactionsRepo.parReservation(reservationId);
  if (!tx || tx.statut !== "SUCCES") return false;
  if (!tx.reference_externe_psp) throw new Error(`transaction ${tx.id} sans référence prestataire : remboursement impossible`);

  const remboursee = await transactionsRepo.marquerRembourse(tx.id, montantRembourse);
  if (!remboursee) return true; // déjà fait par un traitement concurrent
  if (montantRembourse > 0) await psp.rembourser(tx.reference_externe_psp, montantRembourse);

  const rev = await reversementsRepo.parReservation(reservationId);
  if (!rev || rev.statut !== "PLANIFIE") return true;
  if (penalite <= 0) {
    await reversementsRepo.supprimer(rev.id);
    return true;
  }
  const taux = rev.commission_retenue / rev.montant_brut;
  const commission = arrondi2(penalite * taux);
  await reversementsRepo.recalculer(rev.id, penalite, commission, arrondi2(penalite - commission));
  return true;
}

/** R5 : à la réception de ReservationConfirmee. */
export async function planifierReversement(e: { reservationId: string; partenaireId: string; montantTotal: number; dateFin: string }) {
  const p = await appeler<{ tauxCommission: number }>("partenaires", PARTENAIRES, `/internal/partenaires/${e.partenaireId}`);
  const commission = arrondi2((e.montantTotal * p.tauxCommission) / 100);
  await reversementsRepo.planifier({
    partenaire_id: e.partenaireId,
    reservation_id: e.reservationId,
    montant_brut: e.montantTotal,
    commission_retenue: commission,
    montant_net_partenaire: arrondi2(e.montantTotal - commission),
    date_prevue_virement: ajouterJours(e.dateFin, 2),
  });
}
