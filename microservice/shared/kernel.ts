/**
 * Noyau partagé : règles et utilitaires sans état, copiés dans l'image de chaque service.
 * Aucune donnée métier ici : chaque service garde ses données dans SA base.
 */

export type StatutHttp = 400 | 401 | 403 | 404 | 409 | 422 | 429 | 502 | 503;

/** Violation d'une règle métier : renvoyée à l'appelant avec son code et son statut HTTP. */
export class ErreurMetier extends Error {
  readonly code: string;
  readonly status: StatutHttp;
  constructor(code: string, message: string, status: StatutHttp = 400) {
    super(message);
    this.name = "ErreurMetier";
    this.code = code;
    this.status = status;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function exigerUuid(valeur: unknown, champ: string): string {
  if (typeof valeur !== "string" || !UUID.test(valeur))
    throw new ErreurMetier("PARAMETRE_INVALIDE", `${champ} doit être un UUID.`);
  return valeur;
}

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
export function exigerJour(valeur: unknown, champ: string): string {
  if (typeof valeur !== "string" || !JOUR.test(valeur) || Number.isNaN(Date.parse(valeur)))
    throw new ErreurMetier("PARAMETRE_INVALIDE", `${champ} doit être une date AAAA-MM-JJ.`);
  return valeur;
}

/** Montants en euros à 2 décimales, comme les colonnes NUMERIC(10,2). */
export const arrondi2 = (n: number) => Math.round(n * 100) / 100;

/** Date du jour à Paris, au format AAAA-MM-JJ. */
export const aujourdhuiParis = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());

export function ajouterJours(jour: string, n: number): string {
  const d = new Date(`${jour}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const joursEntre = (debut: string, fin: string) =>
  Math.round((Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${debut}T00:00:00Z`)) / 86_400_000);

export const formatEuros = (euros: number) =>
  euros.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

/** Les colonnes DATE reviennent de pg en texte (voir db.ts) : on garde AAAA-MM-JJ. */
export const jourIso = (v: string | Date) => (typeof v === "string" ? v.slice(0, 10) : v.toISOString().slice(0, 10));

export const instantIso = (v: string | Date | null) => (v === null ? null : new Date(v).toISOString());

export function variable(nom: string, defaut?: string): string {
  const v = process.env[nom] ?? defaut;
  if (v === undefined || v === "") throw new Error(`Variable d'environnement manquante : ${nom}`);
  return v;
}

export const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));
