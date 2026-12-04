/**
 * Supabase access for the modules (server side only).
 * Day-5 rule: a module calls db("<its own schema>") and nothing else.
 */
import { createClient, type PostgrestError } from "@supabase/supabase-js";
import { ErreurMetier, singleton } from "./kernel";

export type SchemaModule = "clients" | "partenaires" | "catalogue" | "reservation" | "paiement" | "notifications";

/** Never hang: a Supabase call that takes more than 10 s fails with a clear error. */
export const fetchLimite: typeof fetch = (input, init) =>
  fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(10_000) });

const client = () =>
  singleton("supabase", () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const cle = process.env.SUPABASE_SECRET_KEY;
    if (!url || !cle)
      throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.local");
    return createClient(url, cle, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: fetchLimite },
    });
  });

export const db = (schema: SchemaModule) => client().schema(schema);

/** Supabase Auth administration. Only for shared/auth.ts. Never sign a user in with this shared client. */
export const authAdmin = () => client().auth.admin;

/** Errors raised by the SQL functions (RAISE EXCEPTION '<CODE>'), turned into business errors. */
const ERREURS_SQL: Record<string, [number, string]> = {
  DATES_INVALIDES: [400, "La date de fin doit être après la date de début."],
  DATES_INDISPONIBLES: [409, "Au moins une des dates demandées est déjà réservée."],
  RESERVATION_NON_CONFIRMABLE: [409, "La réservation n'est plus en attente de paiement (expirée ou déjà traitée)."],
  RESERVATION_INTROUVABLE: [404, "Réservation introuvable."],
  RESERVATION_NON_ANNULABLE: [409, "Cette réservation ne peut plus être annulée."],
  SEJOUR_COMMENCE: [409, "Le séjour a déjà commencé : annulation impossible."],
};

export function traduireErreur(e: PostgrestError): Error {
  const connue = ERREURS_SQL[e.message];
  if (connue) return new ErreurMetier(e.message, connue[1], connue[0] as 400 | 404 | 409);
  if (e.code === "23505") return new ErreurMetier("DOUBLON", `Cette valeur existe déjà (${e.details ?? e.message}).`, 409);
  if (e.code === "23514") return new ErreurMetier("CONTRAINTE", `Valeur refusée par la base (${e.message}).`, 422);
  return new Error(`Supabase [${e.code}] ${e.message}`);
}

/** Unwraps a supabase-js result, or throws. */
export function verifier<T>(res: { data: unknown; error: PostgrestError | null }): T {
  if (res.error) throw traduireErreur(res.error);
  return res.data as T;
}

const TABLES: [SchemaModule, string][] = [
  ["clients", "utilisateurs"], ["partenaires", "comptes"], ["catalogue", "offres"],
  ["reservation", "reservations"], ["paiement", "transactions"], ["notifications", "historique_envois"],
];

/** Diagnostic for GET /api/sante: checks the env vars and that each module's schema is reachable. */
export async function diagnostiquerBase() {
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
    SUPABASE_SECRET_KEY: Boolean(process.env.SUPABASE_SECRET_KEY),
  };
  if (Object.values(env).includes(false)) return { ok: false, env, schemas: {} };

  const schemas: Record<string, string> = {};
  for (const [schema, table] of TABLES) {
    const { error, status } = await db(schema).from(table).select("id").limit(1);
    schemas[`${schema}.${table}`] = error
      ? `ERREUR HTTP ${status} [${error.code}] ${error.message}${error.hint ? ` (hint: ${error.hint})` : ""}`
      : "OK";
  }
  return { ok: Object.values(schemas).every((v) => v === "OK"), env, schemas };
}
