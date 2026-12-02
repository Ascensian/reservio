/**
 * PAIEMENT module, public interface.
 * Implements Réservation's PaiementPort and talks to the external provider through a gateway.
 */
import type { PaiementPort } from "../reservation";
import { ErreurMetier, newId, nowIso } from "../shared/kernel";
import { transactionsTable, type TransactionRecord } from "./internal";
import type { PrestatairePaiementGateway } from "./ports";

export type { PrestatairePaiementGateway };
export { PLAFOND_SIMULE_CENTS } from "./adapters/prestataire-simule";
export type Transaction = Readonly<TransactionRecord>;

export function creerPaiementAdapter(prestataire: PrestatairePaiementGateway): PaiementPort {
  return {
    async payer(demande) {
      const tx: TransactionRecord = {
        id: newId("txn"),
        reservationId: demande.reservationId,
        montantCents: demande.montantCents,
        montantRembourseCents: 0,
        devise: demande.devise,
        statut: "REFUSEE",
        creeLe: nowIso(),
      };
      transactionsTable.set(tx.id, tx);

      const res = await prestataire.capturer({
        montantCents: demande.montantCents,
        devise: demande.devise,
        reference: demande.reservationId,
        email: demande.payeurEmail,
      });
      if (!res.ok) {
        tx.motifRefus = res.motif;
        return { statut: "REFUSE", motif: res.motif };
      }
      tx.statut = "CAPTUREE";
      tx.referencePrestataire = res.referencePrestataire;
      return { statut: "ACCEPTE", transactionId: tx.id };
    },

    async rembourser(transactionId, montantCents) {
      const tx = transactionsTable.get(transactionId);
      if (!tx || !tx.referencePrestataire) throw new ErreurMetier("Transaction introuvable.");
      if (montantCents > tx.montantCents - tx.montantRembourseCents)
        throw new ErreurMetier("Montant de remboursement supérieur au montant payé.");
      await prestataire.rembourser(tx.referencePrestataire, montantCents);
      tx.montantRembourseCents += montantCents;
      tx.statut = tx.montantRembourseCents === tx.montantCents ? "REMBOURSEE" : "PARTIELLEMENT_REMBOURSEE";
    },
  };
}

export function listerTransactions(): Transaction[] {
  return [...transactionsTable.values()]
    .sort((a, b) => b.creeLe.localeCompare(a.creeLe))
    .map((t) => ({ ...t }));
}
