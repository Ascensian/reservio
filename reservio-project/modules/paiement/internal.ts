// INTERNAL to the Paiement module.
import { singleton } from "../shared/kernel";

export type StatutTransaction = "CAPTUREE" | "REFUSEE" | "REMBOURSEE" | "PARTIELLEMENT_REMBOURSEE";

export interface TransactionRecord {
  id: string;
  reservationId: string;
  montantCents: number;
  montantRembourseCents: number;
  devise: "EUR";
  statut: StatutTransaction;
  referencePrestataire?: string;
  motifRefus?: string;
  creeLe: string;
}

export const transactionsTable = singleton("paiement.transactions", () => new Map<string, TransactionRecord>());
