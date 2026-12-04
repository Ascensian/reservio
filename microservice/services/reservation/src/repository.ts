// Accès à reservation_db : le seul code qui touche les tables du schéma reservation.
import type pg from "pg";
import { requete, transaction, une } from "../../../shared/db.ts";
import { instantIso, joursEntre } from "../../../shared/kernel.ts";

export type StatutReservation = "EN_ATTENTE" | "CONFIRMEE" | "EXPIREE" | "ANNULEE";
export const STATUTS: readonly StatutReservation[] = ["EN_ATTENTE", "CONFIRMEE", "EXPIREE", "ANNULEE"];

export interface ReservationRow {
  id: string;
  client_id: string;
  offre_id: string;
  partenaire_id: string;
  offre_titre: string;
  offre_ville: string;
  type_offre: "HEBERGEMENT" | "ACTIVITE";
  date_debut: string;
  date_fin: string;
  prix_unitaire_fige: number;
  montant_total: number;
  statut: StatutReservation;
  expire_le: Date;
  annulee_le: Date | null;
  penalite_annulation: number;
  cree_le: Date;
}

export interface Reservation {
  id: string;
  clientId: string;
  offreId: string;
  partenaireId: string;
  offreTitre: string;
  ville: string;
  typeOffre: "HEBERGEMENT" | "ACTIVITE";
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

export const versReservation = (r: ReservationRow): Reservation => ({
  id: r.id,
  clientId: r.client_id,
  offreId: r.offre_id,
  partenaireId: r.partenaire_id,
  offreTitre: r.offre_titre,
  ville: r.offre_ville,
  typeOffre: r.type_offre,
  dateDebut: r.date_debut,
  dateFin: r.date_fin,
  nuits: joursEntre(r.date_debut, r.date_fin),
  prixUnitaireFige: r.prix_unitaire_fige,
  montantTotal: r.montant_total,
  statut: r.statut,
  expireLe: instantIso(r.expire_le)!,
  annuleeLe: instantIso(r.annulee_le),
  penaliteAnnulation: r.penalite_annulation,
  creeLe: instantIso(r.cree_le)!,
});

/** Écrit un événement dans l'outbox, dans la transaction en cours. */
async function versOutbox(c: pg.PoolClient, type: string, donnees: Record<string, unknown>) {
  await c.query("INSERT INTO reservation.outbox (type, donnees) VALUES ($1, $2)", [type, JSON.stringify(donnees)]);
}

export const reservationsRepo = {
  /** R1 + R3 en une transaction SQL (voir sql/002_fonctions.sql). */
  async creer(p: {
    clientId: string; offreId: string; partenaireId: string; titre: string; ville: string; type: string;
    dateDebut: string; dateFin: string; prixUnitaire: number;
  }) {
    return (await une<ReservationRow>(
      "SELECT * FROM reservation.creer_reservation($1, $2, $3, $4, $5, $6, $7, $8, $9)",
      [p.clientId, p.offreId, p.partenaireId, p.titre, p.ville, p.type, p.dateDebut, p.dateFin, p.prixUnitaire],
    ))!;
  },

  /** Confirme ET écrit l'événement ReservationConfirmee dans la même transaction. */
  async confirmer(id: string, evenement: (r: ReservationRow) => Record<string, unknown>) {
    return transaction(async (c) => {
      const r = (await c.query<ReservationRow>("SELECT * FROM reservation.confirmer_reservation($1)", [id])).rows[0];
      await versOutbox(c, "ReservationConfirmee", evenement(r));
      return r;
    });
  },

  /** Annule ET écrit l'événement ReservationAnnulee dans la même transaction. */
  async annuler(id: string, evenement: (r: ReservationRow, dernierSejourClient: string | null) => Record<string, unknown>) {
    return transaction(async (c) => {
      const r = (await c.query<ReservationRow>("SELECT * FROM reservation.annuler_reservation($1)", [id])).rows[0];
      // R7 : fin du dernier séjour encore confirmé de ce client (la date est recalculée chez Clients).
      const d = await c.query<{ date_fin: string | null }>(
        "SELECT max(date_fin)::text AS date_fin FROM reservation.reservations WHERE client_id = $1 AND statut = 'CONFIRMEE'",
        [r.client_id],
      );
      await versOutbox(c, "ReservationAnnulee", evenement(r, d.rows[0]?.date_fin ?? null));
      return r;
    });
  },

  async expirer() {
    return (await une<{ n: number }>("SELECT reservation.expirer_reservations() AS n"))?.n ?? 0;
  },

  async parId(id: string) {
    return une<ReservationRow>("SELECT * FROM reservation.reservations WHERE id = $1", [id]);
  },

  async parClient(clientId: string) {
    return requete<ReservationRow>("SELECT * FROM reservation.reservations WHERE client_id = $1 ORDER BY cree_le DESC", [clientId]);
  },

  async lister(f: { statut?: StatutReservation; partenaireId?: string; limite: number }) {
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (f.statut) {
      params.push(f.statut);
      conditions.push(`statut = $${params.length}`);
    }
    if (f.partenaireId) {
      params.push(f.partenaireId);
      conditions.push(`partenaire_id = $${params.length}`);
    }
    params.push(f.limite);
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    return requete<ReservationRow>(
      `SELECT * FROM reservation.reservations ${where} ORDER BY cree_le DESC LIMIT $${params.length}`,
      params,
    );
  },

  async statistiques() {
    const parStatut = await requete<{ statut: StatutReservation; nombre: number; montant: number }>(
      `SELECT statut, count(*)::int AS nombre, coalesce(sum(montant_total), 0)::numeric(12,2) AS montant
         FROM reservation.reservations GROUP BY statut`,
    );
    const penalites = await une<{ total: number }>(
      "SELECT coalesce(sum(penalite_annulation), 0)::numeric(12,2) AS total FROM reservation.reservations WHERE statut = 'ANNULEE'",
    );
    const outbox = await une<{ en_attente: number }>(
      "SELECT count(*)::int AS en_attente FROM reservation.outbox WHERE publie_le IS NULL",
    );
    return { parStatut, penalitesRetenues: penalites?.total ?? 0, evenementsEnAttenteDePublication: outbox?.en_attente ?? 0 };
  },
};

// ---------------------------------------------------------------------------
// Relais de l'outbox : publie sur RabbitMQ les événements pas encore publiés.
// FOR UPDATE SKIP LOCKED : plusieurs réplicas du service peuvent relayer sans doublon.
// ---------------------------------------------------------------------------
export async function relayerOutbox(publier: (type: string, donnees: Record<string, unknown>, id: string) => Promise<void>) {
  return transaction(async (c) => {
    const lot = await c.query<{ id: string; type: string; donnees: Record<string, unknown> }>(
      `SELECT id, type, donnees FROM reservation.outbox WHERE publie_le IS NULL
        ORDER BY cree_le LIMIT 50 FOR UPDATE SKIP LOCKED`,
    );
    for (const e of lot.rows) {
      await publier(e.type, e.donnees, e.id);
      await c.query("UPDATE reservation.outbox SET publie_le = now() WHERE id = $1", [e.id]);
    }
    return lot.rowCount ?? 0;
  });
}
