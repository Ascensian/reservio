/**
 * Controller du microservice PMS (Property Management System).
 * Le partenaire y gère l'exploitation de ses biens : planning, fermetures, arrivées et départs.
 */
import type { FastifyInstance } from "fastify";
import { appeler } from "../../../shared/appels.ts";
import { exigerRole, S } from "../../../shared/http.ts";
import { ajouterJours, aujourdhuiParis, ErreurMetier, exigerJour, joursEntre, variable } from "../../../shared/kernel.ts";
import { pmsRepo } from "./repository.ts";

const CATALOGUE = variable("CATALOGUE_URL", "http://catalogue:3000");

async function exigerOffreDuPartenaire(offreId: string, partenaireId: string) {
  const offre = await appeler<{ partenaireId: string; type: "HEBERGEMENT" | "ACTIVITE" }>("catalogue", CATALOGUE, `/offres/${offreId}`);
  if (offre.partenaireId !== partenaireId) throw new ErreurMetier("ACCES_INTERDIT", "Cette offre appartient à un autre partenaire.", 403);
  return offre;
}

export function routes(app: FastifyInstance) {
  app.get<{ Querystring: { du?: string; au?: string } }>(
    "/pms/planning",
    {
      schema: {
        tags: ["PMS"],
        summary: "Planning : séjours et fermetures sur une période (partenaire)",
        description: "Par défaut : d'aujourd'hui à dans 60 jours. `au` est exclu.",
        querystring: { type: "object", properties: { du: S.jour, au: S.jour } },
      },
    },
    async (req) => {
      const u = exigerRole(req, "partenaire");
      const du = req.query.du ?? aujourdhuiParis();
      const au = req.query.au ?? ajouterJours(du, 60);
      if (au <= du) throw new ErreurMetier("DATES_INVALIDES", "« au » doit être après « du ».");
      const [sejours, fermetures] = await Promise.all([pmsRepo.sejoursPartenaire(u.id, du, au), pmsRepo.fermeturesPartenaire(u.id, du, au)]);
      return { du, au, sejours, fermetures };
    },
  );

  app.get(
    "/pms/tableau-de-bord",
    { schema: { tags: ["PMS"], summary: "Arrivées et départs du jour, occupation à 30 jours (partenaire)" } },
    async (req) => {
      const u = exigerRole(req, "partenaire");
      const aujourdhui = aujourdhuiParis();
      const t = await pmsRepo.tableauDeBord(u.id, aujourdhui, ajouterJours(aujourdhui, 30));
      return {
        date: aujourdhui,
        arriveesDuJour: t?.arrivees ?? 0,
        departsDuJour: t?.departs ?? 0,
        sejoursEnCours: t?.en_cours ?? 0,
        sejoursAVenir: t?.a_venir ?? 0,
        nuitsReservees30Jours: t?.nuits_30_jours ?? 0,
        chiffreAffaires30Jours: t?.ca_30_jours ?? 0,
      };
    },
  );

  app.post<{ Body: { offreId: string; dateDebut: string; dateFin?: string; motif?: string } }>(
    "/pms/fermetures",
    {
      schema: {
        tags: ["PMS"],
        summary: "Fermer des dates à la réservation (partenaire)",
        description: "dateFin est exclue (comme un départ). Pour une activité, dateFin peut être omise : un seul jour est fermé.",
        body: {
          type: "object",
          required: ["offreId", "dateDebut"],
          properties: { offreId: S.uuid, dateDebut: S.jour, dateFin: S.jour, motif: { type: "string", maxLength: 200 } },
        },
      },
    },
    async (req, reply) => {
      const u = exigerRole(req, "partenaire");
      await exigerOffreDuPartenaire(req.body.offreId, u.id);
      const dateDebut = exigerJour(req.body.dateDebut, "dateDebut");
      const dateFin = req.body.dateFin ? exigerJour(req.body.dateFin, "dateFin") : ajouterJours(dateDebut, 1);
      if (joursEntre(dateDebut, dateFin) < 1) throw new ErreurMetier("DATES_INVALIDES", "La date de fin doit être après la date de début.");
      if (dateDebut < aujourdhuiParis()) throw new ErreurMetier("DATES_INVALIDES", "On ne peut pas fermer des dates passées.");
      const conflits = await pmsRepo.sejoursChevauchant(req.body.offreId, dateDebut, dateFin);
      if (conflits.length > 0)
        throw new ErreurMetier(
          "SEJOURS_EXISTANTS",
          `${conflits.length} séjour(s) confirmé(s) sur ces dates : annulez-les avant de fermer.`,
          409,
        );
      const f = await pmsRepo.ajouterFermeture({
        offreId: req.body.offreId, partenaireId: u.id, dateDebut, dateFin, motif: req.body.motif?.trim() || "Fermeture",
      });
      return reply.code(201).send(f);
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/pms/fermetures/:id",
    { schema: { tags: ["PMS"], summary: "Rouvrir des dates (partenaire)", params: S.paramId } },
    async (req) => {
      const u = exigerRole(req, "partenaire");
      const f = await pmsRepo.supprimerFermeture(req.params.id, u.id);
      if (!f) throw new ErreurMetier("FERMETURE_INTROUVABLE", "Fermeture introuvable.", 404);
      return f;
    },
  );

  for (const [action, de, vers, texte] of [
    ["arrivee", "PREVU", "ARRIVE", "Enregistrer l'arrivée du client (check-in)"],
    ["depart", "ARRIVE", "PARTI", "Enregistrer le départ du client (check-out)"],
  ] as const) {
    app.post<{ Params: { id: string } }>(
      `/pms/sejours/:id/${action}`,
      { schema: { tags: ["PMS"], summary: `${texte} (partenaire). id = identifiant de la réservation`, params: S.paramId } },
      async (req) => {
        const u = exigerRole(req, "partenaire");
        const actuel = await pmsRepo.sejour(req.params.id);
        if (!actuel || actuel.partenaire_id !== u.id) throw new ErreurMetier("SEJOUR_INTROUVABLE", "Séjour introuvable.", 404);
        // Une arrivée n'est possible qu'à partir du premier jour du séjour (heure de Paris).
        if (vers === "ARRIVE" && actuel.date_debut > aujourdhuiParis())
          throw new ErreurMetier("TROP_TOT", `Arrivée possible à partir du ${actuel.date_debut}.`, 409);
        const s = await pmsRepo.changerStatut(req.params.id, u.id, de, vers);
        if (s) return s;
        throw new ErreurMetier("TRANSITION_INVALIDE", `Le séjour est ${actuel.statut} : action « ${action} » impossible.`, 409);
      },
    );
  }

  // ----- Appel interne : Réservation -> PMS, avant de créer une réservation -----
  app.get<{ Querystring: { offreId: string; dateDebut: string; dateFin: string } }>(
    "/internal/disponibilite",
    {
      schema: {
        hide: true,
        querystring: {
          type: "object",
          required: ["offreId", "dateDebut", "dateFin"],
          properties: { offreId: S.uuid, dateDebut: S.jour, dateFin: S.jour },
        },
      },
    },
    async (req) => {
      const f = await pmsRepo.fermeturesChevauchant(req.query.offreId, req.query.dateDebut, req.query.dateFin);
      return f.length === 0
        ? { disponible: true }
        : { disponible: false, motif: `${f[0].motif}, du ${f[0].date_debut} au ${f[0].date_fin}` };
    },
  );

  // ----- Administration -----
  app.get("/admin/pms/sejours", { schema: { tags: ["Administration"], summary: "Tous les séjours suivis par le PMS (admin)" } }, async (req) => {
    exigerRole(req, "admin");
    return pmsRepo.tousLesSejours();
  });
  app.get("/admin/pms/fermetures", { schema: { tags: ["Administration"], summary: "Toutes les fermetures (admin)" } }, async (req) => {
    exigerRole(req, "admin");
    return pmsRepo.toutesLesFermetures();
  });
}
