// Accès à paiement_db : le seul code qui touche les tables du schéma paiement.
import { requete, une } from "../../../shared/db.ts";
import { instantIso } from "../../../shared/kernel.ts";

export type StatutTransaction = "EN_COURS" | "SUCCES" | "ECHEC" | "REMBOURSE";

export interface TransactionRow {
  id: string;
  reservation_id: string;
  prestataire: string;
  reference_externe_psp: string | null;
  montant: number;
  montant_rembourse: number;
  statut: StatutTransaction;
  cree_le: Date;
}

interface ReversementRow {
  id: string;
  partenaire_id: string;
  reservation_id: string;
  montant_brut: number;
  commission_retenue: number;
  montant_net_partenaire: number;
  date_prevue_virement: string;
  statut: "PLANIFIE" | "VERSE";
  cree_le: Date;
}

export interface Reversement {
  id: string;
  partenaireId: string;
  reservationId: string;
  montantBrut: number;
  commissionRetenue: number;
  montantNetPartenaire: number;
  datePrevueVirement: string;
  statut: "PLANIFIE" | "VERSE";
}

export const versReversement = (r: ReversementRow): Reversement => ({
  id: r.id,
  partenaireId: r.partenaire_id,
  reservationId: r.reservation_id,
  montantBrut: r.montant_brut,
  commissionRetenue: r.commission_retenue,
  montantNetPartenaire: r.montant_net_partenaire,
  datePrevueVirement: r.date_prevue_virement,
  statut: r.statut,
});

export const versTransaction = (t: TransactionRow) => ({
  id: t.id,
  reservationId: t.reservation_id,
  prestataire: t.prestataire,
  referenceExterne: t.reference_externe_psp,
  montant: t.montant,
  montantRembourse: t.montant_rembourse,
  statut: t.statut,
  creeLe: instantIso(t.cree_le),
});

export const transactionsRepo = {
  parReservation: (reservationId: string) =>
    une<TransactionRow>("SELECT * FROM paiement.transactions WHERE reservation_id = $1", [reservationId]),

  async inserer(t: { reservationId: string; prestataire: string; montant: number }) {
    return (await une<TransactionRow>(
      "INSERT INTO paiement.transactions (reservation_id, prestataire, montant, statut) VALUES ($1, $2, $3, 'EN_COURS') RETURNING *",
      [t.reservationId, t.prestataire, t.montant],
    ))!;
  },

  /** Passe la transaction à EN_COURS seulement si elle n'y est pas déjà (deux clics « Payer » simultanés). */
  async reprendre(id: string, montant: number, prestataire: string) {
    return une<TransactionRow>(
      `UPDATE paiement.transactions SET statut = 'EN_COURS', montant = $2, prestataire = $3
        WHERE id = $1 AND statut = 'ECHEC' RETURNING *`,
      [id, montant, prestataire],
    );
  },

  async maj(id: string, statut: StatutTransaction, reference?: string) {
    await requete(
      "UPDATE paiement.transactions SET statut = $2, reference_externe_psp = coalesce($3, reference_externe_psp) WHERE id = $1",
      [id, statut, reference ?? null],
    );
  },

  /** SUCCES -> REMBOURSE, une seule fois (renvoie null si déjà fait). */
  async marquerRembourse(id: string, montant: number) {
    return une<TransactionRow>(
      `UPDATE paiement.transactions SET statut = 'REMBOURSE', montant_rembourse = $2
        WHERE id = $1 AND statut = 'SUCCES' RETURNING *`,
      [id, montant],
    );
  },

  lister: (limite = 200) => requete<TransactionRow>("SELECT * FROM paiement.transactions ORDER BY cree_le DESC LIMIT $1", [limite]),
};

export const reversementsRepo = {
  /** Idempotent : un événement rejoué ne crée pas de second reversement. */
  async planifier(r: Omit<ReversementRow, "id" | "statut" | "cree_le">) {
    await requete(
      `INSERT INTO paiement.reversements_partenaires
         (partenaire_id, reservation_id, montant_brut, commission_retenue, montant_net_partenaire, date_prevue_virement)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (reservation_id) DO NOTHING`,
      [r.partenaire_id, r.reservation_id, r.montant_brut, r.commission_retenue, r.montant_net_partenaire, r.date_prevue_virement],
    );
  },
  parReservation: (reservationId: string) =>
    une<ReversementRow>("SELECT * FROM paiement.reversements_partenaires WHERE reservation_id = $1", [reservationId]),
  async recalculer(id: string, brut: number, commission: number, net: number) {
    await requete(
      `UPDATE paiement.reversements_partenaires
          SET montant_brut = $2, commission_retenue = $3, montant_net_partenaire = $4 WHERE id = $1`,
      [id, brut, commission, net],
    );
  },
  supprimer: (id: string) => requete("DELETE FROM paiement.reversements_partenaires WHERE id = $1", [id]),
  async parPartenaire(partenaireId: string) {
    return (await requete<ReversementRow>(
      "SELECT * FROM paiement.reversements_partenaires WHERE partenaire_id = $1 ORDER BY date_prevue_virement DESC",
      [partenaireId],
    )).map(versReversement);
  },
  async lister() {
    return (await requete<ReversementRow>(
      "SELECT * FROM paiement.reversements_partenaires ORDER BY date_prevue_virement DESC LIMIT 500",
    )).map(versReversement);
  },
  async marquerVerse(id: string) {
    const r = await une<ReversementRow>(
      "UPDATE paiement.reversements_partenaires SET statut = 'VERSE' WHERE id = $1 AND statut = 'PLANIFIE' RETURNING *",
      [id],
    );
    return r && versReversement(r);
  },
};
