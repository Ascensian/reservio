/**
 * Controller du microservice CATALOGUE.
 * Chemins vus de l'extérieur : http://localhost:8000/api + chemin ci-dessous (l'API Gateway retire /api).
 */
import type { FastifyInstance } from "fastify";
import { exigerRole, S } from "../../../shared/http.ts";
import { arrondi2, ErreurMetier } from "../../../shared/kernel.ts";
import { offresRepo, TYPES_OFFRE, type TypeOffre } from "./repository.ts";

const offreIntrouvable = () => new ErreurMetier("OFFRE_INTROUVABLE", "Offre introuvable.", 404);

const corpsOffre = {
  type: "object",
  required: ["type", "titre", "ville", "prix"],
  additionalProperties: false,
  properties: {
    type: { type: "string", enum: TYPES_OFFRE },
    titre: { type: "string", minLength: 1, maxLength: 200 },
    ville: { type: "string", minLength: 1, maxLength: 120 },
    prix: { type: "number", minimum: 0, maximum: 99999999 },
  },
} as const;

export function routes(app: FastifyInstance) {
  app.get<{ Querystring: { ville?: string; type?: TypeOffre } }>(
    "/offres",
    {
      schema: {
        tags: ["Catalogue"],
        summary: "Rechercher les offres réservables (public)",
        security: S.public,
        querystring: {
          type: "object",
          properties: { ville: { type: "string" }, type: { type: "string", enum: TYPES_OFFRE } },
        },
      },
    },
    async (req) => offresRepo.rechercher({ ville: req.query.ville?.trim(), type: req.query.type, reservablesSeulement: true }),
  );

  app.get(
    "/offres/mes-offres",
    { schema: { tags: ["Catalogue"], summary: "Mes offres, y compris retirées (partenaire)" } },
    async (req) => {
      const u = exigerRole(req, "partenaire");
      return offresRepo.rechercher({ partenaireId: u.id, reservablesSeulement: false });
    },
  );

  app.get<{ Params: { id: string } }>(
    "/offres/:id",
    { schema: { tags: ["Catalogue"], summary: "Lire une offre (public, y compris retirée)", security: S.public, params: S.paramId } },
    async (req) => (await offresRepo.parId(req.params.id)) ?? Promise.reject(offreIntrouvable()),
  );

  app.post<{ Body: { type: TypeOffre; titre: string; ville: string; prix: number } }>(
    "/offres",
    { schema: { tags: ["Catalogue"], summary: "Publier une offre (partenaire)", body: corpsOffre } },
    async (req, reply) => {
      const u = exigerRole(req, "partenaire");
      const titre = req.body.titre.trim();
      const ville = req.body.ville.trim();
      if (!titre || !ville) throw new ErreurMetier("PARAMETRE_INVALIDE", "Le titre et la ville sont obligatoires.");
      const offre = await offresRepo.inserer({ partenaireId: u.id, type: req.body.type, titre, ville, prix: arrondi2(req.body.prix) });
      return reply.code(201).send(offre);
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/offres/:id",
    { schema: { tags: ["Catalogue"], summary: "Retirer une de mes offres (partenaire)", params: S.paramId } },
    async (req) => {
      const u = exigerRole(req, "partenaire");
      return (await offresRepo.desactiver(req.params.id, u.id)) ?? Promise.reject(offreIntrouvable());
    },
  );

  // ----- Administration -----
  app.get<{ Querystring: { partenaireId?: string } }>(
    "/admin/offres",
    {
      schema: {
        tags: ["Administration"],
        summary: "Toutes les offres, y compris retirées et suspendues (admin)",
        querystring: { type: "object", properties: { partenaireId: S.uuid } },
      },
    },
    async (req) => {
      exigerRole(req, "admin");
      return offresRepo.rechercher({ partenaireId: req.query.partenaireId, reservablesSeulement: false });
    },
  );

  app.patch<{ Params: { id: string }; Body: { suspendue: boolean } }>(
    "/admin/offres/:id",
    {
      schema: {
        tags: ["Administration"],
        summary: "Suspendre ou rétablir une offre (modération, admin)",
        params: S.paramId,
        body: { type: "object", required: ["suspendue"], additionalProperties: false, properties: { suspendue: { type: "boolean" } } },
      },
    },
    async (req) => {
      exigerRole(req, "admin");
      return (await offresRepo.suspendre(req.params.id, req.body.suspendue)) ?? Promise.reject(offreIntrouvable());
    },
  );
}
