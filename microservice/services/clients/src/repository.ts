// Accès à clients_db : le seul code qui touche la table clients.utilisateurs.
import { requete, une } from "../../../shared/db.ts";
import { instantIso } from "../../../shared/kernel.ts";

interface UtilisateurRow {
  id: string;
  email: string;
  nom: string;
  telephone: string | null;
  dernier_sejour_le: Date | null;
  cree_le: Date;
}

export interface Client {
  id: string;
  email: string;
  nom: string;
  telephone: string | null;
  dernierSejourLe: string | null;
  creeLe: string;
}

const versClient = (r: UtilisateurRow): Client => ({
  id: r.id,
  email: r.email,
  nom: r.nom,
  telephone: r.telephone,
  dernierSejourLe: instantIso(r.dernier_sejour_le),
  creeLe: instantIso(r.cree_le)!,
});

export const clientsRepo = {
  async inserer(c: { id: string; email: string; nom: string; telephone: string | null }) {
    const r = await une<UtilisateurRow>(
      "INSERT INTO clients.utilisateurs (id, email, nom, telephone) VALUES ($1, $2, $3, $4) RETURNING *",
      [c.id, c.email, c.nom, c.telephone],
    );
    return versClient(r!);
  },
  async parId(id: string) {
    const r = await une<UtilisateurRow>("SELECT * FROM clients.utilisateurs WHERE id = $1", [id]);
    return r && versClient(r);
  },
  async parEmail(email: string) {
    const r = await une<UtilisateurRow>("SELECT * FROM clients.utilisateurs WHERE email = $1", [email]);
    return r && versClient(r);
  },
  async lister() {
    return (await requete<UtilisateurRow>("SELECT * FROM clients.utilisateurs ORDER BY cree_le DESC")).map(versClient);
  },
  async enregistrerSejour(clientId: string, dateFin: string) {
    await requete("SELECT clients.enregistrer_sejour($1, $2)", [clientId, dateFin]);
  },
  /** Une annulation peut ramener la date au séjour confirmé précédent, ou l'effacer. */
  async definirDernierSejour(clientId: string, dateFin: string | null) {
    await requete("UPDATE clients.utilisateurs SET dernier_sejour_le = $2 WHERE id = $1", [clientId, dateFin]);
  },
  async purger() {
    const r = await une<{ n: number }>("SELECT clients.purger_clients_inactifs() AS n");
    return r?.n ?? 0;
  },
};
