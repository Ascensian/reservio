/** Controller du microservice PARTENAIRES (hébergeurs et prestataires d'activités). */
import type { FastifyInstance } from "fastify";
import { exigerRole, S } from "../../../shared/http.ts";
import { creerCompte, MOT_DE_PASSE_VALIDE, supprimerCompte } from "../../../shared/keycloak.ts";
import { ErreurMetier } from "../../../shared/kernel.ts";
import { partenairesRepo } from "./repository.ts";

/** Seul un IBAN masqué est conservé : « FR76 **** 1234 ». */
export function masquerIban(iban: string): string {
  const brut = iban.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(brut)) throw new ErreurMetier("PARAMETRE_INVALIDE", "IBAN invalide.");
  return `${brut.slice(0, 4)} **** ${brut.slice(-4)}`;
}

const introuvable = () => new ErreurMetier("PARTENAIRE_INTROUVABLE", "Partenaire introuvable.", 404);

interface Inscription {
  nom: string;
  email: string;
  password: string;
  iban?: string;
}

export function routes(app: FastifyInstance) {
  app.post<{ Body: Inscription }>(
    "/partenaires/inscription",
    {
      schema: {
        tags: ["Partenaires"],
        summary: "Créer un compte partenaire (public) : compte Keycloak + profil",
        security: S.public,
        body: {
          type: "object",
          required: ["nom", "email", "password"],
          properties: {
            nom: { type: "string", minLength: 1, maxLength: 200, description: "Raison sociale" },
            email: { type: "string", format: "email" },
            password: { type: "string", minLength: 8 },
            iban: { type: "string", maxLength: 40 },
          },
        },
      },
    },
    async (req, reply) => {
      const email = req.body.email.trim().toLowerCase();
      const raisonSociale = req.body.nom.trim();
      if (!raisonSociale) throw new ErreurMetier("PARAMETRE_INVALIDE", "La raison sociale est obligatoire.");
      if (!MOT_DE_PASSE_VALIDE(req.body.password))
        throw new ErreurMetier("PARAMETRE_INVALIDE", "Le mot de passe doit contenir au moins 8 caractères et au maximum 72 octets.");
      const ibanMasque = req.body.iban?.trim() ? masquerIban(req.body.iban) : null;
      if (await partenairesRepo.parEmail(email)) throw new ErreurMetier("DOUBLON", "Un compte existe déjà avec cet email.", 409);

      const id = await creerCompte({ email, motDePasse: req.body.password, nom: raisonSociale, role: "partenaire" });
      try {
        return reply.code(201).send(await partenairesRepo.inserer({ id, raisonSociale, email, ibanMasque }));
      } catch (e) {
        await supprimerCompte(id);
        throw e;
      }
    },
  );

  app.get(
    "/partenaires",
    { schema: { tags: ["Partenaires"], summary: "Liste publique des partenaires", security: S.public } },
    async () =>
      (await partenairesRepo.lister()).map((p) => ({ id: p.id, raisonSociale: p.raisonSociale, emailContact: p.emailContact })),
  );

  app.get("/partenaires/moi", { schema: { tags: ["Partenaires"], summary: "Mon compte (partenaire)" } }, async (req) => {
    const u = exigerRole(req, "partenaire");
    return (await partenairesRepo.parId(u.id)) ?? Promise.reject(introuvable());
  });

  // ----- Appels internes (réseau privé uniquement) -----
  app.get<{ Params: { id: string } }>("/internal/partenaires/:id", { schema: { hide: true, params: S.paramId } }, async (req) => {
    return (await partenairesRepo.parId(req.params.id)) ?? Promise.reject(introuvable());
  });

  // ----- Administration -----
  app.get("/admin/partenaires", { schema: { tags: ["Administration"], summary: "Tous les partenaires (admin)" } }, async (req) => {
    exigerRole(req, "admin");
    return partenairesRepo.lister();
  });

  app.patch<{ Params: { id: string }; Body: { tauxCommission: number } }>(
    "/admin/partenaires/:id",
    {
      schema: {
        tags: ["Administration"],
        summary: "Modifier le taux de commission d'un partenaire (admin, R5)",
        params: S.paramId,
        body: {
          type: "object",
          required: ["tauxCommission"],
          additionalProperties: false,
          properties: { tauxCommission: { type: "number", minimum: 0, maximum: 50 } },
        },
      },
    },
    async (req) => {
      exigerRole(req, "admin");
      return (await partenairesRepo.changerTaux(req.params.id, req.body.tauxCommission)) ?? Promise.reject(introuvable());
    },
  );
}
