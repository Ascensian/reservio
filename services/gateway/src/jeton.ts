/** Checks the access token kept in Supabase's session cookies. The services still check who may do what. */
import { createRemoteJWKSet, decodeProtectedHeader, errors, jwtVerify } from "jose";
import { config } from "./config.ts";

const cles = createRemoteJWKSet(new URL(config.jwt.jwks), { timeoutDuration: 3_000 });
let averti = false;

/** @supabase/ssr stores the session as JSON, in base64url, split over several cookies when it is long. */
function lireSession(cookies: string | undefined): { access_token: string; refresh_token?: string } | null {
  const morceaux: [numero: number, valeur: string][] = [];
  for (const c of cookies?.split(";") ?? []) {
    const [, numero, valeur] = /^\s*sb-.+?-auth-token(?:\.(\d+))?=(.*)$/.exec(c) ?? [];
    if (valeur !== undefined) morceaux.push([Number(numero ?? -1), valeur.trim()]);
  }
  try {
    const brut = decodeURIComponent(morceaux.sort((a, b) => a[0] - b[0]).map(([, v]) => v).join(""));
    const json = brut.startsWith("base64-") ? Buffer.from(brut.slice(7), "base64url").toString("utf8") : brut;
    const session = JSON.parse(json) as { access_token?: unknown; refresh_token?: string };
    return typeof session.access_token === "string" ? (session as { access_token: string }) : null;
  } catch {
    return null;
  }
}

/** Throws if the keys can't be read: that is a failure of the platform, not of the visitor. */
export async function estConnecte(cookies: string | undefined): Promise<boolean> {
  const session = lireSession(cookies);
  if (!session) return false;
  let alg: string | undefined;
  try {
    alg = decodeProtectedHeader(session.access_token).alg;
  } catch {
    return false; // not a token
  }
  try {
    // Older Supabase projects sign with a shared secret (HS256), which the gateway doesn't have.
    if (alg === "HS256") {
      if (!averti) console.warn("[jeton] HS256 tokens: checked by the monolith only. Enable asymmetric signing keys in Supabase.");
      averti = true;
      return true;
    }
    await jwtVerify(session.access_token, cles, { issuer: config.jwt.issuer, audience: config.jwt.audience });
    return true;
  } catch (err) {
    // Genuine but out of date: the monolith renews the session with the refresh token.
    if (err instanceof errors.JWTExpired) return Boolean(session.refresh_token);
    if (err instanceof errors.JWKSTimeout || !(err instanceof errors.JOSEError) || err.code === "ERR_JOSE_GENERIC") throw err;
    return false;
  }
}
