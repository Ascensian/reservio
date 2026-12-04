/** Controller du microservice RÉSERVATION. */
import type { FastifyInstance } from "fastify";
import { exigerRole, S } from "../../../shared/http.ts";
import { ErreurMetier } from "../../../shared/kernel.ts";
import { annulerReservation, creerReservation, listerReservationsClient, lireReservation, payerReservation } from "./domaine.ts";
import { reservationsRepo, STATUTS, versReservation, type StatutReservation } from "./repository.ts";

export function routes(app: FastifyInstance) {
  app.post<{ Body: { offreId: string; dateDebut: string; dateFin?: string; clientId?: string } }>(
    "/reservations",
    {
      schema: {
        tags: ["Réservations"],
        summary: "Étape 1 : réserver (client). Statut EN_ATTENTE, à payer sous 15 min (R2)",
        description: "Hébergement : dateFin obligatoire (jour du départ, 1 à 30 nuits). Activité : dateFin ignorée.",
        body: {
          type: "object",
          required: ["offreId", "dateDebut"],
          properties: {
            offreId: S.uuid,
            dateDebut: S.jour,
            dateFin: S.jour,
            clientId: { ...S.uuid, description: "Facultatif (compatibilité V1) : doit valoir l'identifiant du jeton." },
          },
        },
      },
    },
    async (req, reply) => {
      const u = exigerRole(req, "client");
      if (req.body.clientId && req.body.clientId !== u.id)
        throw new ErreurMetier("ACCES_INTERDIT", "Vous ne pouvez réserver que pour vous-même.", 403);
      return reply.code(201).send(await creerReservation(u, req.body));
    },
  );

  app.get(
    "/reservations/mes-reservations",
    { schema: { tags: ["Réservations"], summary: "Mes réservations (client)" } },
    async (req) => listerReservationsClient(exigerRole(req, "client").id),
  );

  app.get<{ Params: { id: string } }>(
    "/reservations/:id",
    { schema: { tags: ["Réservations"], summary: "Lire une de mes réservations (client propriétaire ou admin)", params: S.paramId } },
    async (req) => lireReservation(exigerRole(req, "client", "admin"), req.params.id),
  );

  app.post<{ Params: { id: string } }>(
    "/reservations/:id/paiement",
    {
      schema: {
        tags: ["Réservations"],
        summary: "Étape 2 : payer (client). 200 = CONFIRMEE, 402 = paiement refusé (réessayable)",
        description: "Paiement simulé : tout montant supérieur à 3 000 € est refusé, pour tester le cas 402.",
        params: S.paramId,
      },
    },
    async (req, reply) => {
      const resultat = await payerReservation(exigerRole(req, "client"), req.params.id);
      return reply.code(resultat.paiement.statut === "ECHEC" ? 402 : 200).send(resultat);
    },
  );

  app.post<{ Params: { id: string } }>(
    "/reservations/:id/annulation",
    {
      schema: {
        tags: ["Réservations"],
        summary: "Annuler (client). R4 : 0 % > 48 h, 50 % de 48 h à 24 h, 100 % ≤ 24 h",
        params: S.paramId,
      },
    },
    async (req) => annulerReservation(exigerRole(req, "client"), req.params.id),
  );

  // ----- Administration -----
  app.get<{ Querystring: { statut?: StatutReservation; partenaireId?: string; limite?: number } }>(
    "/admin/reservations",
    {
      schema: {
        tags: ["Administration"],
        summary: "Toutes les réservations (admin)",
        querystring: {
          type: "object",
          properties: {
            statut: { type: "string", enum: STATUTS },
            partenaireId: S.uuid,
            limite: { type: "integer", minimum: 1, maximum: 1000, default: 200 },
          },
        },
      },
    },
    async (req) => {
      exigerRole(req, "admin");
      await reservationsRepo.expirer();
      return (await reservationsRepo.lister({ statut: req.query.statut, partenaireId: req.query.partenaireId, limite: req.query.limite ?? 200 }))
        .map(versReservation);
    },
  );

  app.get(
    "/admin/statistiques",
    { schema: { tags: ["Administration"], summary: "Chiffres clés des réservations (admin)" } },
    async (req) => {
      exigerRole(req, "admin");
      await reservationsRepo.expirer();
      return reservationsRepo.statistiques();
    },
  );
}
