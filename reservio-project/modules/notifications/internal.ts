// INTERNAL to Notifications: the only code that touches the `notifications` schema.
import { db, verifier } from "../shared/db";
import { singleton } from "../shared/kernel";
import type { MessageriePort } from "./ports";

export interface EnvoiRow {
  id: string;
  destinataire_id: string;
  canal: "EMAIL" | "SMS";
  evenement_source: string;
  statut_envoi: string;
  cree_le: string;
}

const envois = () => db("notifications").from("historique_envois");

export const envoisRepo = {
  async journaliser(e: Pick<EnvoiRow, "destinataire_id" | "canal" | "evenement_source" | "statut_envoi">) {
    verifier(await envois().insert(e));
  },
  async parDestinataire(id: string) {
    return verifier<EnvoiRow[]>(await envois().select().eq("destinataire_id", id).order("cree_le", { ascending: false }));
  },
};

export const deps = singleton("notifications.deps", () => ({ messagerie: null as MessageriePort | null }));
