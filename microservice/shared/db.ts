/**
 * Accès à LA base du service (une base PostgreSQL dédiée par microservice).
 * Aucun service ne connaît l'adresse de la base d'un autre : DATABASE_URL lui est propre.
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";
import { attendre, ErreurMetier, variable, type StatutHttp } from "./kernel.ts";

// DATE -> "AAAA-MM-JJ" (pas de décalage de fuseau) ; NUMERIC -> number (montants à 2 décimales).
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1700, (v) => Number.parseFloat(v));

export const pool = new pg.Pool({
  connectionString: variable("DATABASE_URL"),
  max: Number(process.env.DB_POOL_MAX ?? 10),
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 30_000,
  statement_timeout: 10_000,
});
pool.on("error", (err) => console.error("[db] connexion perdue", err.message));

/** Erreurs levées par les fonctions SQL (RAISE EXCEPTION '<CODE>') traduites en erreurs métier. */
const ERREURS_SQL: Record<string, [StatutHttp, string]> = {
  DATES_INVALIDES: [400, "La date de fin doit être après la date de début."],
  DATES_INDISPONIBLES: [409, "Au moins une des dates demandées est déjà réservée."],
  RESERVATION_NON_CONFIRMABLE: [409, "La réservation n'est plus en attente de paiement (expirée ou déjà traitée)."],
  RESERVATION_INTROUVABLE: [404, "Réservation introuvable."],
  RESERVATION_NON_ANNULABLE: [409, "Cette réservation ne peut plus être annulée."],
  SEJOUR_COMMENCE: [409, "Le séjour a déjà commencé : annulation impossible."],
};

export function traduireErreur(e: unknown): unknown {
  const err = e as { message?: string; code?: string; detail?: string };
  const connue = err.message ? ERREURS_SQL[err.message] : undefined;
  if (connue) return new ErreurMetier(err.message!, connue[1], connue[0]);
  if (err.code === "23505") return new ErreurMetier("DOUBLON", `Cette valeur existe déjà (${err.detail ?? err.message}).`, 409);
  if (err.code === "23514") return new ErreurMetier("CONTRAINTE", `Valeur refusée par la base (${err.message}).`, 422);
  return e;
}

export async function requete<T extends pg.QueryResultRow>(sql: string, params: unknown[] = []): Promise<T[]> {
  try {
    return (await pool.query<T>(sql, params)).rows;
  } catch (e) {
    throw traduireErreur(e);
  }
}

export async function une<T extends pg.QueryResultRow>(sql: string, params: unknown[] = []): Promise<T | null> {
  return (await requete<T>(sql, params))[0] ?? null;
}

/** Exécute fn dans une transaction SQL (BEGIN / COMMIT, ROLLBACK en cas d'erreur). */
export async function transaction<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const r = await fn(c);
    await c.query("COMMIT");
    return r;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw traduireErreur(e);
  } finally {
    c.release();
  }
}

/**
 * Applique les scripts SQL du service (dossier sql/, ordre alphabétique) au démarrage.
 * Les scripts sont idempotents ; un verrou consultatif évite que deux réplicas migrent en même temps.
 */
export async function migrer(dossier: string) {
  for (let essai = 1; ; essai++) {
    try {
      await pool.query("SELECT 1");
      break;
    } catch (e) {
      if (essai >= 30) throw e;
      console.info(`[db] base pas encore prête (essai ${essai}), nouvel essai dans 2 s`);
      await attendre(2_000);
    }
  }
  const fichiers = (await readdir(dossier)).filter((f) => f.endsWith(".sql")).sort();
  const c = await pool.connect();
  try {
    await c.query("SELECT pg_advisory_lock(424242)");
    for (const f of fichiers) {
      await c.query(await readFile(join(dossier, f), "utf8"));
      console.info(`[db] script appliqué : ${f}`);
    }
  } finally {
    await c.query("SELECT pg_advisory_unlock(424242)").catch(() => {});
    c.release();
  }
}

export async function baseOk(): Promise<boolean> {
  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
