/** Documentation OpenAPI des routes propres à la passerelle (authentification, santé). */
const TOKEN_URL = process.env.KEYCLOAK_PUBLIC_TOKEN_URL ?? "http://localhost:8080/realms/reservio/protocol/openid-connect/token";

const erreur = {
  type: "object",
  properties: { erreur: { type: "object", properties: { code: { type: "string" }, message: { type: "string" } } } },
};

const reponseJetons = {
  type: "object",
  properties: {
    accessToken: { type: "string", description: "À copier dans « Authorize » (bearerAuth)" },
    refreshToken: { type: "string" },
    tokenType: { type: "string", example: "Bearer" },
    expiresIn: { type: "integer", example: 3600 },
    session: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        email: { type: "string" },
        nom: { type: "string" },
        role: { type: "string", enum: ["admin", "partenaire", "client"] },
      },
    },
  },
};

export const specGateway = {
  openapi: "3.0.3",
  info: {
    title: "Réservio · API Gateway",
    version: "2.0.0",
    description: [
      "Point d'entrée unique de Réservio V2. Toutes les routes `/api/*` passent par ici.",
      "",
      "**Tester avec un jeton :** appelez `POST /api/auth/connexion` (comptes de démo ci-dessous), copiez `accessToken`,",
      "cliquez sur **Authorize** puis collez-le dans *bearerAuth*. Ou utilisez le flux OAuth2 *keycloak* (client_id `reservio-front`).",
      "",
      "| Rôle | Email | Mot de passe |",
      "|---|---|---|",
      "| admin | admin@reservio.fr | Reservio123! |",
      "| client | camille.martin@example.com | Reservio123! |",
      "| partenaire | contact@gites-vercors.example | Reservio123! |",
      "",
      "Choisissez un microservice dans le sélecteur en haut à droite pour voir ses routes.",
    ].join("\n"),
  },
  servers: [{ url: "/", description: "API Gateway" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      keycloak: { type: "oauth2", flows: { password: { tokenUrl: TOKEN_URL, scopes: {} } } },
    },
  },
  paths: {
    "/api/auth/connexion": {
      post: {
        tags: ["Authentification"],
        summary: "Se connecter (Keycloak, password grant) : renvoie le JWT",
        description: "Limité à 10 tentatives par minute et par adresse IP (anti force brute).",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: { email: { type: "string", example: "camille.martin@example.com" }, password: { type: "string", example: "Reservio123!" } },
              },
            },
          },
        },
        responses: {
          200: { description: "Jetons", content: { "application/json": { schema: reponseJetons } } },
          401: { description: "IDENTIFIANTS_INVALIDES", content: { "application/json": { schema: erreur } } },
          429: { description: "TROP_DE_REQUETES", content: { "application/json": { schema: erreur } } },
        },
      },
    },
    "/api/auth/rafraichir": {
      post: {
        tags: ["Authentification"],
        summary: "Obtenir un nouveau jeton d'accès avec le refreshToken",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", required: ["refreshToken"], properties: { refreshToken: { type: "string" } } } } },
        },
        responses: { 200: { description: "Jetons", content: { "application/json": { schema: reponseJetons } } } },
      },
    },
    "/api/auth/deconnexion": {
      post: {
        tags: ["Authentification"],
        summary: "Fermer la session Keycloak",
        requestBody: {
          content: { "application/json": { schema: { type: "object", properties: { refreshToken: { type: "string" } } } } },
        },
        responses: { 200: { description: "{ ok: true }" } },
      },
    },
    "/api/auth/session": {
      get: {
        tags: ["Authentification"],
        summary: "Qui suis-je ? (décodage du jeton vérifié ; null sans jeton)",
        security: [{ bearerAuth: [] }, { keycloak: [] }, {}],
        responses: { 200: { description: "Session ou null" }, 401: { description: "Jeton invalide ou expiré" } },
      },
    },
    "/health": {
      get: {
        tags: ["Santé"],
        summary: "Health check agrégé : chaque microservice (base + bus) et Keycloak",
        responses: { 200: { description: "Tout est UP" }, 503: { description: "Au moins un service est DOWN" } },
      },
    },
  },
};
