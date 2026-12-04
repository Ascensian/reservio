/**
 * PAIEMENT module, public interface.
 * - implements Réservation's PaiementPort
 * - talks to the external payment provider through PrestatairePaiementGateway (R6: no card data stored)
 * - plans partner payouts: 15 % commission, transfer on the stay's end date + 2 days (R5)
 */
import * as partenaires from "../partenaires";
import type { PaiementPort, ReservationAnnulee, ReservationConfirmee, ReservationExpiree } from "../reservation";
import { eventBus } from "../shared/event-bus";
import { ajouterJours, arrondi2, ErreurMetier, exigerUuid } from "../shared/kernel";
import { reversementsRepo, transactionsRepo, type ReversementRow } from "./internal";
import type { PrestatairePaiementGateway } from "./ports";

export type { PrestatairePaiementGateway };
export { PLAFOND_SIMULE_EUROS } from "./adapters/prestataire-simule";

/**
 * Refunds a booking's payment, minus the penalty (R4). Does nothing if there is no payment left to refund.
 * Can run twice: the payout comes first, and REMBOURSE is only written once everything else is done.
 */
async function annulerPaiement(psp: PrestatairePaiementGateway, reservationId: string, montantRembourse: number, penalite: number) {
  const tx = await transactionsRepo.parReservation(reservationId);
  if (!tx || tx.statut !== "SUCCES") return;
  if (!tx.reference_externe_psp)
    throw new Error(`Paiement: transaction ${tx.id} has no provider reference, cannot refund`);

  await ajusterReversement(reservationId, penalite);
  if (montantRembourse > 0) await psp.rembourser(tx.reference_externe_psp, montantRembourse);
  // The schema has no "partially refunded" status: REMBOURSE also covers a 50 % refund.
  await transactionsRepo.maj(tx.id, { statut: "REMBOURSE" });
}

/** R4 + R5: the partner keeps 85 % of the penalty, or nothing if there is no penalty. */
async function ajusterReversement(reservationId: string, penalite: number) {
  const rev = await reversementsRepo.parReservation(reservationId);
  if (!rev || rev.statut !== "PLANIFIE") return;
  if (penalite <= 0) return reversementsRepo.supprimer(rev.id);
  const taux = Number(rev.commission_retenue) / Number(rev.montant_brut);
  const commission = arrondi2(penalite * taux);
  await reversementsRepo.maj(rev.id, {
    montant_brut: penalite,
    commission_retenue: commission,
    montant_net_partenaire: arrondi2(penalite - commission),
  });
}

export function creerPaiementAdapter(psp: PrestatairePaiementGateway): PaiementPort {
  return {
    async payer({ reservationId, montant }) {
      // reservation_id is UNIQUE: a failed attempt is reused for the retry.
      const existante = await transactionsRepo.parReservation(reservationId);
      // Already charged (e.g. the confirmation was interrupted): let Réservation finish, never charge twice.
      if (existante?.statut === "SUCCES") return { statut: "SUCCES", transactionId: existante.id };
      if (existante?.statut === "REMBOURSE")
        throw new ErreurMetier("DEJA_REMBOURSEE", "Le paiement de cette réservation a déjà été remboursé.", 409);
      if (existante?.statut === "EN_COURS")
        throw new ErreurMetier("PAIEMENT_EN_COURS", "Un paiement est déjà en cours pour cette réservation.", 409);

      const tx = existante
        ? await transactionsRepo.maj(existante.id, { statut: "EN_COURS", montant, prestataire: psp.nom })
        : await transactionsRepo.inserer({ reservation_id: reservationId, prestataire: psp.nom, montant });

      try {
        const res = await psp.capturer({ montant, reference: reservationId });
        if (!res.ok) {
          await transactionsRepo.maj(tx.id, { statut: "ECHEC" });
          return { statut: "ECHEC", motif: res.motif };
        }
        await transactionsRepo.maj(tx.id, { statut: "SUCCES", reference_externe_psp: res.referenceExterne });
        return { statut: "SUCCES", transactionId: tx.id };
      } catch (err) {
        await transactionsRepo.maj(tx.id, { statut: "ECHEC" });
        throw err;
      }
    },

    async rembourser({ reservationId, montant }) {
      await annulerPaiement(psp, reservationId, montant, 0);
    },
  };
}

/** R5: plans the partner payout once the booking is confirmed. */
async function planifierReversement(e: ReservationConfirmee) {
  if (await reversementsRepo.parReservation(e.reservationId)) return; // event delivered twice
  const taux = await partenaires.lireTauxCommission(e.partenaireId);
  const commission = arrondi2((e.montantTotal * taux) / 100);
  await reversementsRepo.inserer({
    partenaire_id: e.partenaireId,
    reservation_id: e.reservationId,
    montant_brut: e.montantTotal,
    commission_retenue: commission,
    montant_net_partenaire: arrondi2(e.montantTotal - commission),
    date_prevue_virement: ajouterJours(e.dateFin, 2),
  });
}

export function demarrerPaiement(psp: PrestatairePaiementGateway) {
  eventBus.subscribe<ReservationConfirmee>("ReservationConfirmee", planifierReversement);
  eventBus.subscribe<ReservationAnnulee>("ReservationAnnulee", (e) =>
    annulerPaiement(psp, e.reservationId, arrondi2(e.montantTotal - e.penalite), e.penalite),
  );
  // Paid, but never confirmed (e.g. the database was unreachable): give the money back.
  eventBus.subscribe<ReservationExpiree>("ReservationExpiree", (e) => annulerPaiement(psp, e.reservationId, e.montantTotal, 0));
}

export interface Reversement {
  id: string;
  reservationId: string;
  montantBrut: number;
  commissionRetenue: number;
  montantNetPartenaire: number;
  datePrevueVirement: string;
  statut: ReversementRow["statut"];
}

export async function listerReversements(partenaireId: string): Promise<Reversement[]> {
  return (await reversementsRepo.parPartenaire(exigerUuid(partenaireId, "partenaireId"))).map((r) => ({
    id: r.id,
    reservationId: r.reservation_id,
    montantBrut: Number(r.montant_brut),
    commissionRetenue: Number(r.commission_retenue),
    montantNetPartenaire: Number(r.montant_net_partenaire),
    datePrevueVirement: r.date_prevue_virement,
    statut: r.statut,
  }));
}
