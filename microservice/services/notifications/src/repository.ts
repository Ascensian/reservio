// Accès à notifications_db.
import { requete, une } from "../../../shared/db.ts";
import { instantIso } from "../../../shared/kernel.ts";

interface EnvoiRow {
  id: string;
  destinataire_id: string;
  canal: "EMAIL" | "SMS";
  evenement_source: string;
  sujet: string | null;
  statut_envoi: string;
  cree_le: Date;
}

const versEnvoi = (e: EnvoiRow) => ({
  id: e.id,
  destinataireId: e.destinataire_id,
  canal: e.canal,
  evenementSource: e.evenement_source,
  sujet: e.sujet,
  statutEnvoi: e.statut_envoi,
  creeLe: instantIso(e.cree_le),
});

export const envoisRepo = {
  dejaEnvoye: async (evenementId: string, destinataireId: string) =>
    (await une(
      "SELECT 1 FROM notifications.historique_envois WHERE evenement_id = $1 AND destinataire_id = $2 AND statut_envoi = 'ENVOYE'",
      [evenementId, destinataireId],
    )) !== null,

  async journaliser(e: { destinataireId: string; evenementSource: string; evenementId: string; sujet: string; statut: string }) {
    await requete(
      `INSERT INTO notifications.historique_envois (destinataire_id, canal, evenement_source, evenement_id, sujet, statut_envoi)
       VALUES ($1, 'EMAIL', $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
      [e.destinataireId, e.evenementSource, e.evenementId, e.sujet, e.statut],
    );
  },

  async parDestinataire(id: string) {
    return (await requete<EnvoiRow>(
      "SELECT * FROM notifications.historique_envois WHERE destinataire_id = $1 ORDER BY cree_le DESC",
      [id],
    )).map(versEnvoi);
  },

  async lister() {
    return (await requete<EnvoiRow>("SELECT * FROM notifications.historique_envois ORDER BY cree_le DESC LIMIT 500")).map(versEnvoi);
  },
};
