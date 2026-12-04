// Accès à catalogue_db : le seul code qui touche la table catalogue.offres.
import { requete, une } from "../../../shared/db.ts";
import { instantIso } from "../../../shared/kernel.ts";

export type TypeOffre = "HEBERGEMENT" | "ACTIVITE";
export const TYPES_OFFRE: readonly TypeOffre[] = ["HEBERGEMENT", "ACTIVITE"];

interface OffreRow {
  id: string;
  partenaire_id: string;
  type_offre: TypeOffre;
  titre: string;
  ville: string;
  prix_nuit_ou_unite: number;
  actif: boolean;
  suspendue_par_admin: boolean;
  mis_a_jour_le: Date;
}

export interface Offre {
  id: string;
  partenaireId: string;
  type: TypeOffre;
  titre: string;
  ville: string;
  /** Prix par nuit (HEBERGEMENT) ou par unité (ACTIVITE), en euros. */
  prix: number;
  actif: boolean;
  suspendue: boolean;
  /** Réservable = active ET non suspendue par l'administration. */
  reservable: boolean;
  misAJourLe: string;
}

const versOffre = (r: OffreRow): Offre => ({
  id: r.id,
  partenaireId: r.partenaire_id,
  type: r.type_offre,
  titre: r.titre,
  ville: r.ville,
  prix: r.prix_nuit_ou_unite,
  actif: r.actif,
  suspendue: r.suspendue_par_admin,
  reservable: r.actif && !r.suspendue_par_admin,
  misAJourLe: instantIso(r.mis_a_jour_le)!,
});

export const offresRepo = {
  async inserer(o: { partenaireId: string; type: TypeOffre; titre: string; ville: string; prix: number }) {
    const r = await une<OffreRow>(
      `INSERT INTO catalogue.offres (partenaire_id, type_offre, titre, ville, prix_nuit_ou_unite)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [o.partenaireId, o.type, o.titre, o.ville, o.prix],
    );
    return versOffre(r!);
  },

  async parId(id: string) {
    const r = await une<OffreRow>("SELECT * FROM catalogue.offres WHERE id = $1", [id]);
    return r && versOffre(r);
  },

  async rechercher(f: { ville?: string; type?: TypeOffre; partenaireId?: string; reservablesSeulement: boolean }) {
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (f.reservablesSeulement) conditions.push("actif AND NOT suspendue_par_admin");
    if (f.ville) {
      params.push(`%${f.ville}%`);
      conditions.push(`ville ILIKE $${params.length}`);
    }
    if (f.type) {
      params.push(f.type);
      conditions.push(`type_offre = $${params.length}`);
    }
    if (f.partenaireId) {
      params.push(f.partenaireId);
      conditions.push(`partenaire_id = $${params.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    return (await requete<OffreRow>(`SELECT * FROM catalogue.offres ${where} ORDER BY ville, titre`, params)).map(versOffre);
  },

  async desactiver(id: string, partenaireId: string) {
    const r = await une<OffreRow>(
      `UPDATE catalogue.offres SET actif = FALSE, mis_a_jour_le = NOW()
        WHERE id = $1 AND partenaire_id = $2 RETURNING *`,
      [id, partenaireId],
    );
    return r && versOffre(r);
  },

  async suspendre(id: string, suspendue: boolean) {
    const r = await une<OffreRow>(
      `UPDATE catalogue.offres SET suspendue_par_admin = $2, mis_a_jour_le = NOW() WHERE id = $1 RETURNING *`,
      [id, suspendue],
    );
    return r && versOffre(r);
  },
};
