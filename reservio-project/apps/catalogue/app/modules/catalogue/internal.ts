import type { TypeOffre } from "@reservio/contracts";
import { queryCatalogue } from "../shared/db";

export interface OffreRow {
  id: string;
  partenaire_id: string;
  type_offre: TypeOffre;
  titre: string;
  ville: string;
  prix_nuit_ou_unite: string | number;
  actif: boolean;
  mis_a_jour_le: string;
}

const colonnes = "id, partenaire_id, type_offre, titre, ville, prix_nuit_ou_unite, actif, mis_a_jour_le";

export const offresRepo = {
  async inserer(offre: Pick<OffreRow, "partenaire_id" | "type_offre" | "titre" | "ville" | "prix_nuit_ou_unite">) {
    const result = await queryCatalogue<OffreRow>(
      `INSERT INTO offres (partenaire_id, type_offre, titre, ville, prix_nuit_ou_unite)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING ${colonnes}`,
      [offre.partenaire_id, offre.type_offre, offre.titre, offre.ville, offre.prix_nuit_ou_unite],
    );
    return result.rows[0];
  },

  async parId(id: string) {
    const result = await queryCatalogue<OffreRow>(
      `SELECT ${colonnes} FROM offres WHERE id = $1`,
      [id],
    );
    return result.rows[0] ?? null;
  },

  async rechercher(filtres: { ville?: string; type?: TypeOffre; partenaireId?: string; actifSeulement: boolean }) {
    const conditions: string[] = [];
    const valeurs: unknown[] = [];
    if (filtres.actifSeulement) conditions.push("actif = TRUE");
    if (filtres.ville) {
      valeurs.push(`%${filtres.ville}%`);
      conditions.push(`ville ILIKE $${valeurs.length}`);
    }
    if (filtres.type) {
      valeurs.push(filtres.type);
      conditions.push(`type_offre = $${valeurs.length}`);
    }
    if (filtres.partenaireId) {
      valeurs.push(filtres.partenaireId);
      conditions.push(`partenaire_id = $${valeurs.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const result = await queryCatalogue<OffreRow>(
      `SELECT ${colonnes} FROM offres ${where} ORDER BY ville, titre`,
      valeurs,
    );
    return result.rows;
  },

  async desactiver(id: string, partenaireId: string) {
    const result = await queryCatalogue<OffreRow>(
      `UPDATE offres
       SET actif = FALSE, mis_a_jour_le = NOW()
       WHERE id = $1 AND partenaire_id = $2
       RETURNING ${colonnes}`,
      [id, partenaireId],
    );
    return result.rows[0] ?? null;
  },
};
