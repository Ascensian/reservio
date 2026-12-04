// INTERNAL to Partenaires: the only code that touches the `partenaires` schema.
import { db, verifier } from "../shared/db";

export interface CompteRow {
  id: string;
  raison_sociale: string;
  email_contact: string;
  iban_masque: string | null;
  taux_commission: number;
  cree_le: string;
}

const comptes = () => db("partenaires").from("comptes");

export const comptesRepo = {
  async inserer(c: Pick<CompteRow, "raison_sociale" | "email_contact" | "iban_masque"> & Partial<Pick<CompteRow, "id">>) {
    return verifier<CompteRow>(await comptes().insert(c).select().single());
  },
  async parId(id: string) {
    return verifier<CompteRow | null>(await comptes().select().eq("id", id).maybeSingle());
  },
  async parEmail(email: string) {
    return verifier<CompteRow | null>(await comptes().select().eq("email_contact", email).maybeSingle());
  },
  async lister() {
    return verifier<CompteRow[]>(await comptes().select().order("raison_sociale"));
  },
};
