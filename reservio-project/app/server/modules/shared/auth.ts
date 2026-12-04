/**
 * Supabase Auth: checks passwords and keeps the session in httpOnly cookies, out of reach of browser scripts.
 * It only knows logins (auth.users). Each profile module links its accounts to a login with `auth_user_id`.
 */
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { authAdmin, fetchLimite } from "./db";
import { ErreurMetier } from "./kernel";

/** One client per request: it carries that visitor's session. */
async function authVisiteur() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !cle)
    throw new Error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be set in .env.local");
  const bocal = await cookies();
  return createServerClient(url, cle, {
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll: () => bocal.getAll(),
      setAll: (liste) => liste.forEach(({ name, value, options }) => bocal.set(name, value, options)),
    },
    global: { fetch: fetchLimite },
  }).auth;
}

/** Checks the password, opens the session and returns the login's id. */
export async function ouvrirSession(email: string, motDePasse: string): Promise<string> {
  const { data, error } = await (await authVisiteur()).signInWithPassword({ email: email.trim().toLowerCase(), password: motDePasse });
  if (!error) return data.user.id;
  if (error.code === "invalid_credentials")
    throw new ErreurMetier("IDENTIFIANTS_INVALIDES", "Email ou mot de passe incorrect.", 401);
  if (error.status === 429)
    throw new ErreurMetier("TROP_DE_TENTATIVES", "Trop de tentatives. Réessayez dans quelques minutes.", 429);
  throw error;
}

/** Id of the login behind this request (its signature is verified), or null. Refreshes an expired session. */
export async function lireAuthUserId(): Promise<string | null> {
  const { data, error } = await (await authVisiteur()).getClaims();
  // Supabase unreachable: that is a server error, not a logged-out visitor.
  if (error?.name === "AuthRetryableFetchError") throw error;
  return data?.claims.sub ?? null;
}

export async function fermerSession(): Promise<void> {
  const { error } = await (await authVisiteur()).signOut({ scope: "local" });
  if (!error) return;
  // Supabase didn't answer: log out of this browser anyway.
  console.error("[auth] sign-out failed", error);
  const bocal = await cookies();
  for (const { name } of bocal.getAll()) if (/^sb-.+-auth-token/.test(name)) bocal.delete(name);
}

/**
 * Creates a login, then its profile. If the profile is refused, the login is deleted.
 * The email is NOT verified (no real messaging service in V1), so an existing profile
 * must never be linked to a new login just because the emails match.
 */
export async function creerAvecIdentifiant<T>(
  email: string,
  motDePasse: string,
  creerProfil: (authUserId: string) => Promise<T>,
): Promise<T> {
  // 72 bytes is the limit of bcrypt, which Supabase uses.
  if (motDePasse.length < 8 || new TextEncoder().encode(motDePasse).length > 72)
    throw new ErreurMetier("MOT_DE_PASSE_INVALIDE", "Le mot de passe doit contenir entre 8 et 72 caractères.");

  const { data, error } = await authAdmin().createUser({
    email: email.trim().toLowerCase(),
    password: motDePasse,
    email_confirm: true,
  });
  if (error) {
    if (error.code === "email_exists") throw new ErreurMetier("DOUBLON", "Un compte existe déjà avec cet email.", 409);
    if (error.code === "weak_password") throw new ErreurMetier("MOT_DE_PASSE_INVALIDE", "Ce mot de passe est trop faible.");
    if (error.code === "validation_failed" || error.code === "email_address_invalid")
      throw new ErreurMetier("PARAMETRE_INVALIDE", "Email invalide.");
    throw error;
  }
  try {
    return await creerProfil(data.user.id);
  } catch (err) {
    const { error: echec } = await authAdmin().deleteUser(data.user.id);
    if (echec) console.error(`[auth] login ${data.user.id} has no profile and could not be deleted`, echec);
    throw err;
  }
}
