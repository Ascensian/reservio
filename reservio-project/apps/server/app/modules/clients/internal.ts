// INTERNAL to Clients: the only code that touches the `clients` schema.
import { db, verifier } from "../shared/db";

export interface UtilisateurRow {
  id: string;
  auth_user_id: string | null;
  email: string;
  nom: string;
  telephone: string | null;
  dernier_sejour_le: string | null;
  cree_le: string;
}

const utilisateurs = () => db("clients").from("utilisateurs");

export const utilisateursRepo = {
  async inserer(u: Pick<UtilisateurRow, "email" | "nom" | "telephone"> & Partial<Pick<UtilisateurRow, "id" | "auth_user_id">>) {
    return verifier<UtilisateurRow>(await utilisateurs().insert(u).select().single());
  },
  async parId(id: string) {
    return verifier<UtilisateurRow | null>(await utilisateurs().select().eq("id", id).maybeSingle());
  },
  async parEmail(email: string) {
    return verifier<UtilisateurRow | null>(await utilisateurs().select().eq("email", email).maybeSingle());
  },
  async enregistrerSejour(clientId: string, dateFin: string) {
    verifier(await db("clients").rpc("enregistrer_sejour", { p_client_id: clientId, p_date_fin: dateFin }));
  },
  /** Replaces the date (a cancellation can move it back, or clear it). */
  async definirDernierSejour(clientId: string, dateFin: string | null) {
    verifier(await utilisateurs().update({ dernier_sejour_le: dateFin }).eq("id", clientId));
  },
  async purger() {
    return verifier<number>(await db("clients").rpc("purger_clients_inactifs"));
  },
};
