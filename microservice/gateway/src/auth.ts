/**
 * Sécurité de l'API Gateway : validation des JWT émis par Keycloak, et connexion (password grant).
 *  - signature RS256 vérifiée avec les clés publiques du realm (JWKS, mises en cache)
 *  - émetteur (iss) et expiration (exp) vérifiés ; seuls les jetons d'accès (typ = Bearer) sont acceptés
 */
import { createRemoteJWKSet, errors, jwtVerify, type JWTPayload } from "jose";
import { ErreurMetier, variable } from "../../shared/kernel.ts";
import type { Role, Utilisateur } from "../../shared/http.ts";

const KEYCLOAK = variable("KEYCLOAK_URL", "http://keycloak:8080");
const REALM = variable("KEYCLOAK_REALM", "reservio");
const ISSUER = variable("KEYCLOAK_ISSUER", `http://localhost:8080/realms/${REALM}`);
const CLIENT_FRONT = variable("KEYCLOAK_FRONT_CLIENT_ID", "reservio-front");
const OIDC = `${KEYCLOAK}/realms/${REALM}/protocol/openid-connect`;

const jwks = createRemoteJWKSet(new URL(`${OIDC}/certs`), { cooldownDuration: 30_000, timeoutDuration: 5_000 });

const ROLES_CONNUS: Role[] = ["admin", "partenaire", "client"];

interface Claims extends JWTPayload {
  typ?: string;
  email?: string;
  name?: string;
  preferred_username?: string;
  realm_access?: { roles?: string[] };
}

export async function verifierJeton(jeton: string): Promise<Utilisateur> {
  let p: Claims;
  try {
    ({ payload: p } = await jwtVerify<Claims>(jeton, jwks, { issuer: ISSUER, algorithms: ["RS256"] }));
  } catch (e) {
    if (e instanceof errors.JWTExpired) throw new ErreurMetier("JETON_EXPIRE", "Jeton expiré : reconnectez-vous ou rafraîchissez-le.", 401);
    if (e instanceof errors.JOSEError && !(e instanceof errors.JWKSTimeout))
      throw new ErreurMetier("JETON_INVALIDE", `Jeton invalide (${e.code}).`, 401);
    throw new ErreurMetier("AUTH_INDISPONIBLE", "Le serveur d'authentification (Keycloak) ne répond pas.", 503);
  }
  if (p.typ && p.typ !== "Bearer") throw new ErreurMetier("JETON_INVALIDE", "Seul un jeton d'accès est accepté.", 401);
  if (!p.sub) throw new ErreurMetier("JETON_INVALIDE", "Jeton sans sujet (sub).", 401);
  const roles = (p.realm_access?.roles ?? []).filter((r): r is Role => ROLES_CONNUS.includes(r as Role));
  return { id: p.sub, email: p.email ?? p.preferred_username ?? "", nom: p.name ?? p.preferred_username ?? "", roles };
}

/** Rôle principal pour le front : admin > partenaire > client. */
export const rolePrincipal = (u: Utilisateur): Role | null => ROLES_CONNUS.find((r) => u.roles.includes(r)) ?? null;

export const session = (u: Utilisateur) => ({ id: u.id, email: u.email, nom: u.nom, role: rolePrincipal(u), roles: u.roles });

interface ReponseJeton {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  refresh_expires_in: number;
  token_type: string;
}

async function demanderJeton(params: Record<string, string>) {
  let res: Response;
  try {
    res = await fetch(`${OIDC}/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: CLIENT_FRONT, scope: "openid", ...params }),
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    throw new ErreurMetier("AUTH_INDISPONIBLE", "Le serveur d'authentification (Keycloak) ne répond pas.", 503);
  }
  if (res.status === 400 || res.status === 401) return null;
  if (!res.ok) throw new ErreurMetier("AUTH_INDISPONIBLE", `Keycloak a répondu ${res.status}.`, 503);
  const j = (await res.json()) as ReponseJeton;
  const u = await verifierJeton(j.access_token);
  return {
    accessToken: j.access_token,
    refreshToken: j.refresh_token,
    tokenType: "Bearer",
    expiresIn: j.expires_in,
    refreshExpiresIn: j.refresh_expires_in,
    session: session(u),
  };
}

export async function connexion(email: string, password: string) {
  const r = await demanderJeton({ grant_type: "password", username: email.trim().toLowerCase(), password });
  if (!r) throw new ErreurMetier("IDENTIFIANTS_INVALIDES", "Email ou mot de passe incorrect.", 401);
  return r;
}

export async function rafraichir(refreshToken: string) {
  const r = await demanderJeton({ grant_type: "refresh_token", refresh_token: refreshToken });
  if (!r) throw new ErreurMetier("SESSION_EXPIREE", "Session expirée : reconnectez-vous.", 401);
  return r;
}

/** Révoque la session Keycloak (le jeton d'accès reste valide jusqu'à son expiration, par nature). */
export async function deconnexion(refreshToken: string) {
  await fetch(`${OIDC}/logout`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_FRONT, refresh_token: refreshToken }),
    signal: AbortSignal.timeout(5_000),
  }).catch(() => {});
}

export const urlKeycloak = () => `${KEYCLOAK}/realms/${REALM}`;
