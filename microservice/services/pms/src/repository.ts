// Accès à pms_db.
import { requete, une } from "../../../shared/db.ts";
import { instantIso } from "../../../shared/kernel.ts";

export type StatutSejour = "PREVU" | "ARRIVE" | "PARTI" | "ANNULE";

interface SejourRow {
  reservation_id: string;
  offre_id: string;
  partenaire_id: string;
  client_id: string;
  offre_titre: string;
  date_debut: string;
  date_fin: string;
  montant: number;
  statut: StatutSejour;
  arrive_le: Date | null;
  parti_le: Date | null;
}

interface FermetureRow {
  id: string;
  offre_id: string;
  partenaire_id: string;
  date_debut: string;
  date_fin: string;
  motif: string;
  cree_le: Date;
}

export const versSejour = (s: SejourRow) => ({
  reservationId: s.reservation_id,
  offreId: s.offre_id,
  partenaireId: s.partenaire_id,
  clientId: s.client_id,
  offreTitre: s.offre_titre,
  dateDebut: s.date_debut,
  dateFin: s.date_fin,
  montant: s.montant,
  statut: s.statut,
  arriveLe: instantIso(s.arrive_le),
  partiLe: instantIso(s.parti_le),
});

export const versFermeture = (f: FermetureRow) => ({
  id: f.id,
  offreId: f.offre_id,
  partenaireId: f.partenaire_id,
  dateDebut: f.date_debut,
  dateFin: f.date_fin,
  motif: f.motif,
  creeLe: instantIso(f.cree_le),
});

export const pmsRepo = {
  /** Idempotent : un événement rejoué n'ajoute pas de second séjour. */
  async ajouterSejour(s: Omit<SejourRow, "statut" | "arrive_le" | "parti_le">) {
    await requete(
      `INSERT INTO pms.sejours (reservation_id, offre_id, partenaire_id, client_id, offre_titre, date_debut, date_fin, montant)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (reservation_id) DO NOTHING`,
      [s.reservation_id, s.offre_id, s.partenaire_id, s.client_id, s.offre_titre, s.date_debut, s.date_fin, s.montant],
    );
  },
  annulerSejour: (reservationId: string) =>
    requete("UPDATE pms.sejours SET statut = 'ANNULE' WHERE reservation_id = $1 AND statut = 'PREVU'", [reservationId]),

  async changerStatut(reservationId: string, partenaireId: string, de: StatutSejour, vers: StatutSejour) {
    const colonne = vers === "ARRIVE" ? "arrive_le" : "parti_le";
    const s = await une<SejourRow>(
      `UPDATE pms.sejours SET statut = $4, ${colonne} = now()
        WHERE reservation_id = $1 AND partenaire_id = $2 AND statut = $3 RETURNING *`,
      [reservationId, partenaireId, de, vers],
    );
    return s && versSejour(s);
  },

  sejour: (reservationId: string) => une<SejourRow>("SELECT * FROM pms.sejours WHERE reservation_id = $1", [reservationId]),

  async sejoursPartenaire(partenaireId: string, du: string, au: string) {
    return (await requete<SejourRow>(
      `SELECT * FROM pms.sejours WHERE partenaire_id = $1 AND date_debut < $3 AND date_fin > $2 ORDER BY date_debut`,
      [partenaireId, du, au],
    )).map(versSejour);
  },

  async fermeturesPartenaire(partenaireId: string, du: string, au: string) {
    return (await requete<FermetureRow>(
      `SELECT * FROM pms.fermetures WHERE partenaire_id = $1 AND date_debut < $3 AND date_fin > $2 ORDER BY date_debut`,
      [partenaireId, du, au],
    )).map(versFermeture);
  },

  /** Fermetures qui chevauchent [debut, fin) pour une offre. */
  fermeturesChevauchant: (offreId: string, debut: string, fin: string) =>
    requete<FermetureRow>(
      "SELECT * FROM pms.fermetures WHERE offre_id = $1 AND date_debut < $3 AND date_fin > $2 ORDER BY date_debut",
      [offreId, debut, fin],
    ),

  /** Séjours actifs (prévus ou en cours) qui chevauchent [debut, fin) pour une offre. */
  sejoursChevauchant: (offreId: string, debut: string, fin: string) =>
    requete<SejourRow>(
      `SELECT * FROM pms.sejours WHERE offre_id = $1 AND statut IN ('PREVU', 'ARRIVE')
          AND date_debut < $3 AND date_fin > $2`,
      [offreId, debut, fin],
    ),

  async ajouterFermeture(f: { offreId: string; partenaireId: string; dateDebut: string; dateFin: string; motif: string }) {
    const r = await une<FermetureRow>(
      `INSERT INTO pms.fermetures (offre_id, partenaire_id, date_debut, date_fin, motif) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [f.offreId, f.partenaireId, f.dateDebut, f.dateFin, f.motif],
    );
    return versFermeture(r!);
  },

  async supprimerFermeture(id: string, partenaireId: string) {
    const r = await une<FermetureRow>("DELETE FROM pms.fermetures WHERE id = $1 AND partenaire_id = $2 RETURNING *", [id, partenaireId]);
    return r && versFermeture(r);
  },

  async tableauDeBord(partenaireId: string, aujourdhui: string, dans30Jours: string) {
    return une<{ arrivees: number; departs: number; en_cours: number; a_venir: number; nuits_30_jours: number; ca_30_jours: number }>(
      `SELECT
         count(*) FILTER (WHERE date_debut = $2 AND statut = 'PREVU')::int AS arrivees,
         count(*) FILTER (WHERE date_fin = $2 AND statut = 'ARRIVE')::int AS departs,
         count(*) FILTER (WHERE statut = 'ARRIVE')::int AS en_cours,
         count(*) FILTER (WHERE statut = 'PREVU' AND date_debut >= $2)::int AS a_venir,
         coalesce(sum(least(date_fin, $3::date) - greatest(date_debut, $2::date))
           FILTER (WHERE statut IN ('PREVU', 'ARRIVE', 'PARTI') AND date_debut < $3 AND date_fin > $2), 0)::int AS nuits_30_jours,
         coalesce(sum(montant) FILTER (WHERE statut <> 'ANNULE' AND date_debut >= $2 AND date_debut < $3), 0)::numeric(12,2) AS ca_30_jours
       FROM pms.sejours WHERE partenaire_id = $1`,
      [partenaireId, aujourdhui, dans30Jours],
    );
  },

  async tousLesSejours() {
    return (await requete<SejourRow>("SELECT * FROM pms.sejours ORDER BY date_debut DESC LIMIT 500")).map(versSejour);
  },
  async toutesLesFermetures() {
    return (await requete<FermetureRow>("SELECT * FROM pms.fermetures ORDER BY date_debut DESC LIMIT 500")).map(versFermeture);
  },
};
