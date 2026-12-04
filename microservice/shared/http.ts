/**
 * Socle HTTP commun à tous les microservices (Fastify) :
 *  - format d'erreur unique { "erreur": { "code", "message" } }
 *  - documentation OpenAPI (servie à l'API Gateway, qui l'agrège dans Swagger UI)
 *  - GET /health (base + bus), utilisé par Docker et par l'API Gateway
 *  - identité de l'utilisateur transmise par l'API Gateway (en-têtes X-User-*)
 */
import { randomUUID } from "node:crypto";
import swagger from "@fastify/swagger";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import { ErreurMetier } from "./kernel.ts";

export type Role = "client" | "partenaire" | "admin";

export interface Utilisateur {
  id: string;
  email: string;
  nom: string;
  roles: Role[];
}

declare module "fastify" {
  interface FastifyRequest {
    utilisateur: Utilisateur | null;
  }
}

const SECRET_GATEWAY = process.env.GATEWAY_SECRET ?? "";
const TOKEN_URL = process.env.KEYCLOAK_PUBLIC_TOKEN_URL ?? "http://localhost:8080/realms/reservio/protocol/openid-connect/token";

export interface OptionsService {
  nom: string;
  titre: string;
  description: string;
}

export async function creerService(o: OptionsService): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL ?? "info" },
    genReqId: (req) => (req.headers["x-request-id"] as string | undefined) ?? randomUUID(),
    ajv: { customOptions: { coerceTypes: true, removeAdditional: false, allErrors: false, keywords: ["example"] } },
  });

  await app.register(swagger, {
    openapi: {
      openapi: "3.0.3",
      info: { title: o.titre, description: o.description, version: "2.0.0" },
      servers: [{ url: "/api", description: "Via l'API Gateway (http://localhost:8000)" }],
      components: {
        securitySchemes: {
          bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT", description: "Jeton d'accès Keycloak (POST /api/auth/connexion)." },
          keycloak: { type: "oauth2", flows: { password: { tokenUrl: TOKEN_URL, scopes: {} } }, description: "client_id : reservio-front" },
        },
      },
      security: [{ bearerAuth: [] }, { keycloak: [] }],
    },
  });

  // Identité posée par l'API Gateway après validation du JWT. Ignorée si elle ne vient pas de la passerelle.
  app.decorateRequest("utilisateur", null);
  app.addHook("onRequest", async (req) => {
    const id = req.headers["x-user-id"];
    const secretOk = !SECRET_GATEWAY || req.headers["x-gateway-secret"] === SECRET_GATEWAY;
    req.utilisateur =
      typeof id === "string" && id && secretOk
        ? {
            id,
            email: String(req.headers["x-user-email"] ?? ""),
            nom: decodeURIComponent(String(req.headers["x-user-nom"] ?? "")),
            roles: String(req.headers["x-user-roles"] ?? "").split(",").filter(Boolean) as Role[],
          }
        : null;
  });

  app.setErrorHandler((err: Error & { validation?: unknown; statusCode?: number; code?: string }, req, reply) => {
    if (err instanceof ErreurMetier)
      return reply.code(err.status).send({ erreur: { code: err.code, message: err.message } });
    if (err.validation)
      return reply.code(400).send({ erreur: { code: "PARAMETRE_INVALIDE", message: err.message } });
    if (err.statusCode && err.statusCode < 500)
      return reply.code(err.statusCode).send({ erreur: { code: err.code ?? "REQUETE_INVALIDE", message: err.message } });
    req.log.error(err);
    return reply.code(500).send({ erreur: { code: "ERREUR_INTERNE", message: "Erreur interne du serveur." } });
  });

  app.setNotFoundHandler((req, reply) =>
    reply.code(404).send({ erreur: { code: "ROUTE_INTROUVABLE", message: `${req.method} ${req.url} n'existe pas.` } }),
  );

  app.get("/openapi.json", { schema: { hide: true } }, async () => app.swagger());
  return app;
}

/** GET /health : 200 si toutes les dépendances répondent, 503 sinon. */
export function sante(app: FastifyInstance, nom: string, verifs: Record<string, () => boolean | Promise<boolean>>) {
  app.get("/health", { schema: { hide: true } }, async (_req, reply) => {
    const details: Record<string, "UP" | "DOWN"> = {};
    for (const [k, f] of Object.entries(verifs)) details[k] = (await f()) ? "UP" : "DOWN";
    const ok = Object.values(details).every((v) => v === "UP");
    return reply.code(ok ? 200 : 503).send({ service: nom, statut: ok ? "UP" : "DOWN", details });
  });
}

export async function demarrer(app: FastifyInstance, arreter: () => Promise<void> = async () => {}) {
  const port = Number(process.env.PORT ?? 3000);
  await app.listen({ host: "0.0.0.0", port });
  for (const signal of ["SIGTERM", "SIGINT"] as const)
    process.once(signal, async () => {
      app.log.info(`${signal} reçu : arrêt propre`);
      await app.close();
      await arreter();
      process.exit(0);
    });
}

/** Utilisateur connecté (via la passerelle), sinon 401. */
export function exigerConnexion(req: FastifyRequest): Utilisateur {
  if (!req.utilisateur) throw new ErreurMetier("NON_CONNECTE", "Connectez-vous pour continuer.", 401);
  return req.utilisateur;
}

/** Utilisateur ayant l'un des rôles demandés, sinon 401 / 403. */
export function exigerRole(req: FastifyRequest, ...roles: Role[]): Utilisateur {
  const u = exigerConnexion(req);
  if (!roles.some((r) => u.roles.includes(r)))
    throw new ErreurMetier("ACCES_INTERDIT", `Réservé au rôle ${roles.join(" ou ")}.`, 403);
  return u;
}

/** Schémas OpenAPI réutilisés par les services. */
export const S = {
  uuid: { type: "string", format: "uuid" },
  jour: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", example: "2027-07-14" },
  paramId: { type: "object", required: ["id"], properties: { id: { type: "string", format: "uuid" } } },
  public: [] as Record<string, string[]>[],
} as const;
