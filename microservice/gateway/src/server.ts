/**
 * API GATEWAY : point d'entrée unique de Réservio V2 (http://localhost:8000).
 *  - routage HTTP vers les microservices, sur le réseau Docker privé
 *  - validation des JWT Keycloak et contrôle des rôles (admin, partenaire, client)
 *  - rate limiting par adresse IP (plus strict sur la connexion)
 *  - health check agrégé de tous les services
 *  - Swagger UI regroupant la documentation de tous les services (/docs)
 */
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import rateLimit from "@fastify/rate-limit";
import replyFrom from "@fastify/reply-from";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { ErreurMetier } from "../../shared/kernel.ts";
import type { Utilisateur } from "../../shared/http.ts";
import { connexion, deconnexion, rafraichir, session, urlKeycloak, verifierJeton } from "./auth.ts";
import { estPublique, SERVICES, trouverRoute, type NomService } from "./routes.ts";
import { specGateway } from "./spec.ts";

const SECRET_GATEWAY = process.env.GATEWAY_SECRET ?? "";
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX ?? 300);
const RATE_LIMIT_FENETRE = process.env.RATE_LIMIT_WINDOW ?? "1 minute";
const RATE_LIMIT_CONNEXION = Number(process.env.RATE_LIMIT_LOGIN_MAX ?? 10);

const app = Fastify({
  logger: { level: process.env.LOG_LEVEL ?? "info" },
  // Les réseaux Docker sont des adresses privées : on lit X-Forwarded-For posé par le front (Next.js).
  trustProxy: process.env.TRUST_PROXY ?? "loopback,uniquelocal",
  genReqId: (req) => (req.headers["x-request-id"] as string | undefined) ?? randomUUID(),
  bodyLimit: 1_048_576,
});

// La passerelle ne lit pas les corps : elle les transmet tels quels (sauf pour /api/auth).
app.removeAllContentTypeParsers();
app.addContentTypeParser("*", { parseAs: "buffer" }, (_req, corps, done) => done(null, corps));

const lireJson = (req: FastifyRequest): Record<string, unknown> => {
  try {
    const v: unknown = JSON.parse((req.body as Buffer | undefined)?.toString() || "{}");
    if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch {
    /* plus bas */
  }
  throw new ErreurMetier("JSON_INVALIDE", "Le corps de la requête doit être un objet JSON.");
};
const texte = (b: Record<string, unknown>, k: string) => (typeof b[k] === "string" ? (b[k] as string) : "");

app.setErrorHandler((err: Error & { statusCode?: number; code?: string }, req, reply) => {
  if (err instanceof ErreurMetier) return reply.code(err.status).send({ erreur: { code: err.code, message: err.message } });
  if (err.statusCode === 429)
    return reply.code(429).send({ erreur: { code: "TROP_DE_REQUETES", message: `Trop de requêtes : ${err.message}` } });
  if (err.statusCode && err.statusCode < 500)
    return reply.code(err.statusCode).send({ erreur: { code: err.code ?? "REQUETE_INVALIDE", message: err.message } });
  req.log.error(err);
  return reply.code(500).send({ erreur: { code: "ERREUR_INTERNE", message: "Erreur interne de la passerelle." } });
});
app.setNotFoundHandler((req, reply) =>
  reply.code(404).send({ erreur: { code: "ROUTE_INTROUVABLE", message: `${req.method} ${req.url} n'existe pas.` } }),
);

app.addHook("onRequest", async (req, reply) => {
  reply.header("x-request-id", req.id);
});

// ---------------------------------------------------------------------------
// Rate limiting (avant toute autre vérification : protège aussi contre les jetons forgés en rafale)
// ---------------------------------------------------------------------------
await app.register(rateLimit, {
  global: true,
  max: RATE_LIMIT_MAX,
  timeWindow: RATE_LIMIT_FENETRE,
  keyGenerator: (req) => req.ip,
  allowList: (req) => req.url.startsWith("/health") || req.url.startsWith("/docs"),
  addHeadersOnExceeding: { "x-ratelimit-limit": true, "x-ratelimit-remaining": true, "x-ratelimit-reset": true },
});

// ---------------------------------------------------------------------------
// Authentification (Keycloak)
// ---------------------------------------------------------------------------
app.post("/api/auth/connexion", { config: { rateLimit: { max: RATE_LIMIT_CONNEXION, timeWindow: "1 minute" } } }, async (req) => {
  const b = lireJson(req);
  const email = texte(b, "email") || texte(b, "username");
  const password = texte(b, "password");
  if (!email || !password) throw new ErreurMetier("PARAMETRE_INVALIDE", "email et password sont obligatoires.");
  return connexion(email, password);
});

app.post("/api/auth/rafraichir", async (req) => {
  const refreshToken = texte(lireJson(req), "refreshToken");
  if (!refreshToken) throw new ErreurMetier("PARAMETRE_INVALIDE", "refreshToken est obligatoire.");
  return rafraichir(refreshToken);
});

app.post("/api/auth/deconnexion", async (req) => {
  const refreshToken = texte(lireJson(req), "refreshToken");
  if (refreshToken) await deconnexion(refreshToken);
  return { ok: true };
});

async function utilisateurDeLaRequete(req: FastifyRequest): Promise<Utilisateur | null> {
  const entete = req.headers.authorization;
  if (!entete) return null;
  const [schema, jeton] = entete.split(" ");
  if (schema?.toLowerCase() !== "bearer" || !jeton)
    throw new ErreurMetier("JETON_INVALIDE", "En-tête Authorization attendu : « Bearer <jeton> ».", 401);
  return verifierJeton(jeton);
}

/** Session courante d'après le jeton (null sans jeton). Pratique pour le front et pour la démo. */
app.get("/api/auth/session", async (req) => {
  const u = await utilisateurDeLaRequete(req);
  return u ? session(u) : null;
});

// ---------------------------------------------------------------------------
// Routage vers les microservices
// ---------------------------------------------------------------------------
await app.register(replyFrom, {
  undici: { connections: 128, pipelining: 1, headersTimeout: 20_000, bodyTimeout: 20_000 },
});

const ENTETES_RESERVES = ["x-user-id", "x-user-email", "x-user-nom", "x-user-roles", "x-gateway-secret"];

async function router(req: FastifyRequest, reply: FastifyReply) {
  const [chemin] = req.url.split("?");
  if (chemin.includes("..") || chemin.includes("/internal") || chemin.includes("//"))
    throw new ErreurMetier("ROUTE_INTROUVABLE", "Route inconnue.", 404);
  const route = trouverRoute(chemin);
  if (!route) throw new ErreurMetier("ROUTE_INTROUVABLE", `${req.method} ${chemin} n'existe pas.`, 404);

  const u = await utilisateurDeLaRequete(req);
  if (!u && !estPublique(req.method, chemin))
    throw new ErreurMetier("NON_CONNECTE", "Jeton d'accès manquant : connectez-vous (POST /api/auth/connexion).", 401);
  if (u && route.roles && !route.roles.some((r) => u.roles.includes(r)))
    throw new ErreurMetier("ACCES_INTERDIT", `Réservé au rôle ${route.roles.join(" ou ")}.`, 403);

  const cible = SERVICES[route.service] + req.url.slice("/api".length);
  // Le corps brut est transmis octet pour octet, avec son Content-Type d'origine.
  const corps = req.body as Buffer | undefined;
  const optionsCorps =
    req.method === "GET" || req.method === "HEAD"
      ? {}
      : corps?.length
        ? { body: corps, contentType: req.headers["content-type"] ?? "application/octet-stream" }
        : { body: null };
  return reply.from(cible, {
    ...optionsCorps,
    rewriteRequestHeaders: (_r, entetes) => {
      const h: Record<string, string | string[] | undefined> = { ...entetes };
      for (const k of ENTETES_RESERVES) delete h[k];
      delete h.authorization; // le jeton s'arrête à la passerelle : les services reçoivent l'identité vérifiée
      h["x-request-id"] = req.id;
      if (SECRET_GATEWAY) h["x-gateway-secret"] = SECRET_GATEWAY;
      if (u) {
        h["x-user-id"] = u.id;
        h["x-user-email"] = u.email;
        h["x-user-nom"] = encodeURIComponent(u.nom);
        h["x-user-roles"] = u.roles.join(",");
      }
      return h;
    },
    rewriteHeaders: (entetes) => ({ ...entetes, "x-service": route.service }),
    onError: (rep, { error }) => {
      req.log.error({ err: error, service: route.service }, "service injoignable");
      rep.code(503).send({ erreur: { code: "SERVICE_INDISPONIBLE", message: `Le service ${route.service} ne répond pas.` } });
    },
  });
}

app.all("/api/*", router);

// ---------------------------------------------------------------------------
// Health checks
// ---------------------------------------------------------------------------
app.get("/health/live", async () => ({ service: "api-gateway", statut: "UP" }));

async function sonder(url: string): Promise<{ statut: "UP" | "DOWN"; details?: unknown; ms: number }> {
  const t0 = performance.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2_000) });
    const corps = (await res.json().catch(() => null)) as { details?: unknown } | null;
    return { statut: res.ok ? "UP" : "DOWN", details: corps?.details, ms: Math.round(performance.now() - t0) };
  } catch {
    return { statut: "DOWN", ms: Math.round(performance.now() - t0) };
  }
}

app.get("/health", async (_req, reply) => {
  const noms = Object.keys(SERVICES) as NomService[];
  const resultats = await Promise.all([...noms.map((n) => sonder(`${SERVICES[n]}/health`)), sonder(urlKeycloak())]);
  const services: Record<string, unknown> = Object.fromEntries(noms.map((n, i) => [n, resultats[i]]));
  services.keycloak = resultats[noms.length];
  const ok = resultats.every((r) => r.statut === "UP");
  return reply.code(ok ? 200 : 503).send({ service: "api-gateway", statut: ok ? "UP" : "DEGRADE", horodatage: new Date().toISOString(), services });
});

// ---------------------------------------------------------------------------
// Swagger UI : une page, une entrée par microservice (sélecteur en haut à droite)
// ---------------------------------------------------------------------------
const pageDocs = await readFile(fileURLToPath(new URL("../docs/index.html", import.meta.url)), "utf8");
app.get("/docs", async (_req, reply) => reply.type("text/html").send(pageDocs));
app.get("/docs/specs/gateway.json", async () => specGateway);
app.get<{ Params: { service: string } }>("/docs/specs/:service", async (req) => {
  const nom = req.params.service.replace(/\.json$/, "") as NomService;
  if (!(nom in SERVICES)) throw new ErreurMetier("ROUTE_INTROUVABLE", "Service inconnu.", 404);
  const res = await fetch(`${SERVICES[nom]}/openapi.json`, { signal: AbortSignal.timeout(3_000) }).catch(() => null);
  if (!res?.ok) throw new ErreurMetier("SERVICE_INDISPONIBLE", `La documentation de ${nom} est indisponible.`, 503);
  return res.json();
});
const dossierSwaggerUi = dirname(createRequire(import.meta.url).resolve("swagger-ui-dist/package.json"));
await app.register(fastifyStatic, { root: dossierSwaggerUi, prefix: "/docs/ui/", decorateReply: false });
app.get("/", async (_req, reply) => reply.redirect("/docs"));

await app.listen({ host: "0.0.0.0", port: Number(process.env.PORT ?? 8000) });
for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.once(signal, async () => {
    await app.close();
    process.exit(0);
  });
