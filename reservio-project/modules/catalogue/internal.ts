// INTERNAL to Catalogue: the only code that touches the `catalogue` schema.
import { db, verifier } from "../shared/db";

export type TypeOffre = "HEBERGEMENT" | "ACTIVITE";

export interface OffreRow {
  id: string;
  partenaire_id: string;
  type_offre: TypeOffre;
  titre: string;
  ville: string;
  prix_nuit_ou_unite: number;
  actif: boolean;
  mis_a_jour_le: string;
}

const offres = () => db("catalogue").from("offres");

export const offresRepo = {
  async inserer(o: Pick<OffreRow, "partenaire_id" | "type_offre" | "titre" | "ville" | "prix_nuit_ou_unite">) {
    return verifier<OffreRow>(await offres().insert(o).select().single());
  },
  async parId(id: string) {
    return verifier<OffreRow | null>(await offres().select().eq("id", id).maybeSingle());
  },
  async rechercher(f: { ville?: string; type?: TypeOffre; partenaireId?: string; actifSeulement: boolean }) {
    let q = offres().select();
    if (f.actifSeulement) q = q.eq("actif", true);
    if (f.ville) q = q.ilike("ville", `%${f.ville}%`);
    if (f.type) q = q.eq("type_offre", f.type);
    if (f.partenaireId) q = q.eq("partenaire_id", f.partenaireId);
    return verifier<OffreRow[]>(await q.order("ville").order("titre"));
  },
  async desactiver(id: string, partenaireId: string) {
    return verifier<OffreRow | null>(
      await offres()
        .update({ actif: false, mis_a_jour_le: new Date().toISOString() })
        .eq("id", id)
        .eq("partenaire_id", partenaireId)
        .select()
        .maybeSingle(),
    );
  },
};
