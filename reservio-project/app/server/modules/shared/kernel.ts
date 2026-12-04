/**
 * Shared kernel: the only code every module may import.
 * It holds no business data: each module's data lives in its own Supabase schema.
 */

/** Keeps one instance per server process, even across hot reloads in dev. */
export function singleton<T>(key: string, create: () => T): T {
  const g = globalThis as unknown as Record<string, unknown>;
  const k = `__reservio_${key}`;
  if (!(k in g)) g[k] = create();
  return g[k] as T;
}

/** A business-rule violation: the API returns it to the caller with its code and HTTP status. */
export class ErreurMetier extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 429 = 400,
  ) {
    super(message);
    this.name = "ErreurMetier";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function exigerUuid(valeur: unknown, champ: string): string {
  if (typeof valeur !== "string" || !UUID.test(valeur))
    throw new ErreurMetier("PARAMETRE_INVALIDE", `${champ} doit être un UUID.`);
  return valeur;
}

/** Amounts are euros with 2 decimals, like the NUMERIC(10,2) columns. */
export const arrondi2 = (n: number) => Math.round(n * 100) / 100;

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
/** A real day: 2027-02-31 is refused. */
export function exigerJour(valeur: unknown, champ: string): string {
  if (typeof valeur !== "string" || !JOUR.test(valeur) || Number.isNaN(Date.parse(valeur)) || ajouterJours(valeur, 0) !== valeur)
    throw new ErreurMetier("PARAMETRE_INVALIDE", `${champ} doit être une date AAAA-MM-JJ.`);
  return valeur;
}

/** Today's date in Paris, as YYYY-MM-DD. */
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
