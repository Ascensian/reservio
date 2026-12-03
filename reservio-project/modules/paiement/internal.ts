// INTERNAL to Paiement: the only code that touches the `paiement` schema.
import { db, verifier } from "../shared/db";

export type StatutTransaction = "EN_COURS" | "SUCCES" | "ECHEC" | "REMBOURSE";

export interface TransactionRow {
  id: string;
  reservation_id: string;
  prestataire: string;
  reference_externe_psp: string | null;
  montant: number;
  statut: StatutTransaction;
  cree_le: string;
}

export interface ReversementRow {
  id: string;
  partenaire_id: string;
  reservation_id: string;
  montant_brut: number;
  commission_retenue: number;
  montant_net_partenaire: number;
  date_prevue_virement: string;
  statut: "PLANIFIE" | "VERSE";
  cree_le: string;
}

const transactions = () => db("paiement").from("transactions");
const reversements = () => db("paiement").from("reversements_partenaires");

export const transactionsRepo = {
  async parReservation(reservationId: string) {
    return verifier<TransactionRow | null>(await transactions().select().eq("reservation_id", reservationId).maybeSingle());
  },
  async inserer(t: Pick<TransactionRow, "reservation_id" | "prestataire" | "montant">) {
    return verifier<TransactionRow>(await transactions().insert({ ...t, statut: "EN_COURS" }).select().single());
  },
  async maj(id: string, champs: Partial<Pick<TransactionRow, "statut" | "reference_externe_psp" | "montant" | "prestataire">>) {
    return verifier<TransactionRow>(await transactions().update(champs).eq("id", id).select().single());
  },
};

export const reversementsRepo = {
  async inserer(r: Omit<ReversementRow, "id" | "statut" | "cree_le">) {
    return verifier<ReversementRow>(await reversements().insert(r).select().single());
  },
  async parReservation(reservationId: string) {
    return verifier<ReversementRow | null>(await reversements().select().eq("reservation_id", reservationId).maybeSingle());
  },
  async maj(id: string, champs: Pick<ReversementRow, "montant_brut" | "commission_retenue" | "montant_net_partenaire">) {
    verifier(await reversements().update(champs).eq("id", id));
  },
  async supprimer(id: string) {
    verifier(await reversements().delete().eq("id", id));
  },
  async parPartenaire(partenaireId: string) {
    return verifier<ReversementRow[]>(
      await reversements().select().eq("partenaire_id", partenaireId).order("date_prevue_virement", { ascending: false }),
    );
  },
};
