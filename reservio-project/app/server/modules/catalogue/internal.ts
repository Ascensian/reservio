// INTERNAL to Catalogue: the only code that touches the `catalogue` schema.
import type { OffreEvenement, TypeOffre } from "../partenaires";
import { db, verifier } from "../shared/db";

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
const nuitees = () => db("catalogue").from("nuitees_prises");

export const offresRepo = {
  async parId(id: string) {
    return verifier<OffreRow | null>(await offres().select().eq("id", id).maybeSingle());
  },
  /** See catalogue.rechercher_offres in 005_outbox_evenements.sql. */
  async rechercher(criteres: {
    p_q?: string; p_ville?: string; p_type?: string; p_prix_min?: number; p_prix_max?: number; p_debut?: string; p_fin?: string;
  }) {
    return verifier<OffreRow[]>(await db("catalogue").rpc("rechercher_offres", criteres));
  },
  async enregistrer(e: OffreEvenement) {
    const ligne: OffreRow = {
      id: e.offreId, partenaire_id: e.partenaireId, type_offre: e.typeOffre, titre: e.titre, ville: e.ville,
      prix_nuit_ou_unite: e.prix, actif: e.actif, mis_a_jour_le: e.misAJourLe,
    };
    verifier(await offres().upsert(ligne));
  },
};

export const nuiteesRepo = {
  async bloquer(offreId: string, nuits: string[]) {
    if (nuits.length) verifier(await nuitees().upsert(nuits.map((n) => ({ offre_id: offreId, date_nuit: n }))));
  },
  async liberer(offreId: string, nuits: string[]) {
    verifier(await nuitees().delete().eq("offre_id", offreId).in("date_nuit", nuits));
  },
  async remplacer(offreId: string, nuits: string[]) {
    verifier(await nuitees().delete().eq("offre_id", offreId));
    await nuiteesRepo.bloquer(offreId, nuits);
  },
};
