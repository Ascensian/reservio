const JOUR_MS = 86_400_000;
const PARIS = "Europe/Paris";

const fmtEuros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const fmtJour = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const fmtInstant = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: PARIS });
const fmtIsoParis = new Intl.DateTimeFormat("en-CA", { timeZone: PARIS });
const fmtHeureParis = new Intl.DateTimeFormat("en-GB", { timeZone: PARIS, hour: "2-digit", hourCycle: "h23" });

export const euros = (n: number) => fmtEuros.format(n);
/** "2027-02-10" → "10 févr. 2027" */
export const jour = (iso: string) => fmtJour.format(new Date(`${iso}T00:00:00Z`));
/** Timestamp → "10 févr. 2027, 14:30" (Paris time) */
export const instant = (iso: string) => fmtInstant.format(new Date(iso));
/** "1 nuit", "3 nuits" */
export const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** Day in Paris, as YYYY-MM-DD (the backend uses the same rule). */
export const jourParis = (ms?: number) => fmtIsoParis.format(ms === undefined ? new Date() : new Date(ms));

export const ajouterJours = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + n * JOUR_MS).toISOString().slice(0, 10);

export const joursEntre = (debut: string, fin: string) =>
  Math.round((Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${debut}T00:00:00Z`)) / JOUR_MS);

/** Instant at which a stay starts: 00:00 in Paris. */
export function debutSejour(iso: string): number {
  const minuitUtc = Date.parse(`${iso}T00:00:00Z`);
  const heureParisLaVeille = Number(fmtHeureParis.format(minuitUtc - 12 * 3_600_000));
  return minuitUtc - (heureParisLaVeille - 12) * 3_600_000;
}

/** Remaining time as m:ss */
export function compteARebours(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
