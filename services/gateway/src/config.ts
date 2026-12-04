const env = (nom: string, defaut: string) => process.env[nom] || defaut;

const SUPABASE_URL = env("NEXT_PUBLIC_SUPABASE_URL", "");

export const config = {
  port: Number(env("PORT", "8080")),
  monolithe: env("MONOLITHE_URL", "http://localhost:3000"),
  catalogue: env("CATALOGUE_URL", "http://localhost:4001"),
  /** Who signs the tokens. To move to Keycloak: its realm URL, its JWKS URL, and the client id as audience. */
  jwt: {
    issuer: env("JWT_ISSUER", `${SUPABASE_URL}/auth/v1`),
    jwks: env("JWT_JWKS_URL", `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`),
    audience: env("JWT_AUDIENCE", "authenticated"),
  },
  /** Requests per minute and per IP address, counted separately by each instance of the gateway. */
  limites: { api: Number(env("LIMITE_API", "300")), connexion: Number(env("LIMITE_CONNEXION", "10")) },
  corpsMax: 1_000_000,
};

if (!URL.canParse(config.jwt.jwks)) throw new Error("NEXT_PUBLIC_SUPABASE_URL (or JWT_ISSUER and JWT_JWKS_URL) must be set.");
