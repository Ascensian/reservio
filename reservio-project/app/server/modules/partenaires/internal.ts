// INTERNAL to Partenaires: the only code that touches the `partenaires` schema.
import { db, verifier } from "../shared/db";
import type { TypeOffre } from "./events";

export interface CompteRow {
  id: string;
  auth_user_id: string | null;
  raison_sociale: string;
  email_contact: string;
  iban_masque: string | null;
  taux_commission: number;
  cree_le: string;
}

const comptes = () => db("partenaires").from("comptes");

export const comptesRepo = {
  async inserer(c: Pick<CompteRow, "auth_user_id" | "raison_sociale" | "email_contact" | "iban_masque">) {
    return verifier<CompteRow>(await comptes().insert(c).select().single());
  },
  async parId(id: string) {
    return verifier<CompteRow | null>(await comptes().select().eq("id", id).maybeSingle());
  },
  async parAuth(authUserId: string) {
    return verifier<CompteRow | null>(await comptes().select().eq("auth_user_id", authUserId).maybeSingle());
  },
  async lister() {
    return verifier<CompteRow[]>(await comptes().select().order("raison_sociale"));
  },
};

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

const offres = () => db("partenaires").from("offres");

export const offresRepo = {
  async inserer(o: Pick<OffreRow, "partenaire_id" | "type_offre" | "titre" | "ville" | "prix_nuit_ou_unite">) {
    return verifier<OffreRow>(await offres().insert(o).select().single());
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
  async parPartenaire(partenaireId: string) {
    return verifier<OffreRow[]>(await offres().select().eq("partenaire_id", partenaireId).order("ville").order("titre"));
  },
};
