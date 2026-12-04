import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Role, Session } from "@reservio/contracts";
import * as clients from "@/modules/clients";
import * as partenaires from "@/modules/partenaires";
import * as reservation from "@/modules/reservation";
import { ErreurMetier } from "@/modules/shared/kernel";

export type { Role, Session } from "@reservio/contracts";

export async function authClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL et SUPABASE_PUBLISHABLE_KEY sont requis.");
  const store = await cookies();
  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      path: "/",
    },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (values) => values.forEach(({ name, value, options }) => store.set(name, value, options)),
    },
  });
}

export function exigerOrigine(req: Request) {
  const origin = req.headers.get("origin");
  const origines = (process.env.CORS_ORIGINS ?? "http://localhost:3000").split(",").map((o) => o.trim());
  const host = req.headers.get("host");
  const protocol = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(/:$/, "");
  const memeOrigine = host && origin === `${protocol}://${host}`;
  if (!origin || (!memeOrigine && !origines.includes(origin))) {
    throw new ErreurMetier("ORIGINE_INTERDITE", "Origine de la requête non autorisée.", 403);
  }
}

export async function utilisateur() {
  const auth = await authClient();
  const { data: { user }, error } = await auth.auth.getUser();
  const sessionInvalide = error && (
    error.name === "AuthSessionMissingError" ||
    error.status === 401 ||
    error.status === 403 ||
    error.code === "refresh_token_not_found" ||
    error.code === "refresh_token_already_used" ||
    error.code === "session_not_found"
  );
  if (error && !sessionInvalide) throw error;
  if (error) return null;
  return user;
}

export async function sessionPour(userId: string, role: Role): Promise<Session | null> {
  if (role === "client") {
    const c = await clients.lireClient(userId);
    return c ? { role, id: c.id, nom: c.nom, email: c.email } : null;
  }
  const p = await partenaires.lirePartenaire(userId);
  return p ? { role, id: p.id, nom: p.raisonSociale, email: p.emailContact } : null;
}

export async function exigerCompte(role: Role, id?: string): Promise<Session> {
  const user = await utilisateur();
  if (!user) throw new ErreurMetier("NON_CONNECTE", "Connectez-vous pour continuer.", 401);
  if (id !== undefined && user.id !== id) throw new ErreurMetier("ACCES_INTERDIT", "Accès interdit.", 403);
  const session = await sessionPour(user.id, role);
  if (!session) throw new ErreurMetier("ACCES_INTERDIT", "Accès interdit.", 403);
  return session;
}

export async function exigerReservation(id: string) {
  const session = await exigerCompte("client");
  const r = await reservation.lireReservation(id);
  if (r.clientId !== session.id) throw new ErreurMetier("ACCES_INTERDIT", "Accès interdit.", 403);
  return r;
}
