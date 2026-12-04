// Accès à partenaires_db : le seul code qui touche la table partenaires.comptes.
import { requete, une } from "../../../shared/db.ts";
import { instantIso } from "../../../shared/kernel.ts";

interface CompteRow {
  id: string;
  raison_sociale: string;
  email_contact: string;
  iban_masque: string | null;
  taux_commission: number;
  cree_le: Date;
}

export interface Partenaire {
  id: string;
  raisonSociale: string;
  emailContact: string;
  ibanMasque: string | null;
  /** R5 : pourcentage conservé par la plateforme (15 par défaut). */
  tauxCommission: number;
  creeLe: string;
}

const versPartenaire = (r: CompteRow): Partenaire => ({
  id: r.id,
  raisonSociale: r.raison_sociale,
  emailContact: r.email_contact,
  ibanMasque: r.iban_masque,
  tauxCommission: r.taux_commission,
  creeLe: instantIso(r.cree_le)!,
});

export const partenairesRepo = {
  async inserer(p: { id: string; raisonSociale: string; email: string; ibanMasque: string | null }) {
    const r = await une<CompteRow>(
      "INSERT INTO partenaires.comptes (id, raison_sociale, email_contact, iban_masque) VALUES ($1, $2, $3, $4) RETURNING *",
      [p.id, p.raisonSociale, p.email, p.ibanMasque],
    );
    return versPartenaire(r!);
  },
  async parId(id: string) {
    const r = await une<CompteRow>("SELECT * FROM partenaires.comptes WHERE id = $1", [id]);
    return r && versPartenaire(r);
  },
  async parEmail(email: string) {
    const r = await une<CompteRow>("SELECT * FROM partenaires.comptes WHERE email_contact = $1", [email]);
    return r && versPartenaire(r);
  },
  async lister() {
    return (await requete<CompteRow>("SELECT * FROM partenaires.comptes ORDER BY raison_sociale")).map(versPartenaire);
  },
  async changerTaux(id: string, taux: number) {
    const r = await une<CompteRow>("UPDATE partenaires.comptes SET taux_commission = $2 WHERE id = $1 RETURNING *", [id, taux]);
    return r && versPartenaire(r);
  },
};
