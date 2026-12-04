/** Controller du microservice CLIENTS (voyageurs). */
import type { FastifyInstance } from "fastify";
import { exigerRole, S } from "../../../shared/http.ts";
import { creerCompte, MOT_DE_PASSE_VALIDE, supprimerCompte } from "../../../shared/keycloak.ts";
import { ErreurMetier } from "../../../shared/kernel.ts";
import { clientsRepo } from "./repository.ts";

interface Inscription {
  nom: string;
  email: string;
  password: string;
  telephone?: string;
}

export function routes(app: FastifyInstance) {
  app.post<{ Body: Inscription }>(
    "/clients/inscription",
    {
      schema: {
        tags: ["Clients"],
        summary: "Créer un compte client (public) : compte Keycloak + profil",
        security: S.public,
        body: {
          type: "object",
          required: ["nom", "email", "password"],
          properties: {
            nom: { type: "string", minLength: 1, maxLength: 120 },
            email: { type: "string", format: "email" },
            password: { type: "string", minLength: 8 },
            telephone: { type: "string", maxLength: 30 },
          },
        },
      },
    },
    async (req, reply) => {
      const email = req.body.email.trim().toLowerCase();
      const nom = req.body.nom.trim();
      if (!nom) throw new ErreurMetier("PARAMETRE_INVALIDE", "Le nom est obligatoire.");
      if (!MOT_DE_PASSE_VALIDE(req.body.password))
        throw new ErreurMetier("PARAMETRE_INVALIDE", "Le mot de passe doit contenir au moins 8 caractères et au maximum 72 octets.");
      if (await clientsRepo.parEmail(email)) throw new ErreurMetier("DOUBLON", "Un compte existe déjà avec cet email.", 409);

      const id = await creerCompte({ email, motDePasse: req.body.password, nom, role: "client" });
      try {
        const client = await clientsRepo.inserer({ id, email, nom, telephone: req.body.telephone?.trim() || null });
        return reply.code(201).send(client);
      } catch (e) {
        await supprimerCompte(id); // compensation : pas de compte Keycloak sans profil
        throw e;
      }
    },
  );

  app.get("/clients/moi", { schema: { tags: ["Clients"], summary: "Mon profil (client)" } }, async (req) => {
    const u = exigerRole(req, "client");
    const c = await clientsRepo.parId(u.id);
    if (!c) throw new ErreurMetier("CLIENT_INTROUVABLE", "Aucun profil client n'est associé à ce compte.", 404);
    return c;
  });

  // ----- Appels internes (réseau privé uniquement : bloqués par l'API Gateway) -----
  app.get<{ Params: { id: string } }>("/internal/clients/:id", { schema: { hide: true, params: S.paramId } }, async (req) => {
    const c = await clientsRepo.parId(req.params.id);
    if (!c) throw new ErreurMetier("CLIENT_INTROUVABLE", "Client introuvable.", 404);
    return c;
  });

  // ----- Administration -----
  app.get("/admin/clients", { schema: { tags: ["Administration"], summary: "Tous les clients (admin)" } }, async (req) => {
    exigerRole(req, "admin");
    return clientsRepo.lister();
  });

  app.post(
    "/admin/clients/purge-rgpd",
    { schema: { tags: ["Administration"], summary: "Lancer la purge RGPD R7 maintenant (admin)" } },
    async (req) => {
      exigerRole(req, "admin");
      return { clientsAnonymises: await clientsRepo.purger() };
    },
  );
}
