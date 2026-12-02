/**
 * Shared kernel: the only code every module may import.
 * Holds no business data. Module data lives inside each module.
 */

/** Keeps one instance per server process, even across hot reloads in dev. */
export function singleton<T>(key: string, create: () => T): T {
  const g = globalThis as unknown as Record<string, unknown>;
  const k = `__reservio_${key}`;
  if (!(k in g)) g[k] = create();
  return g[k] as T;
}

export const newId = (prefix: string) =>
  `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;

export const nowIso = () => new Date().toISOString();

/** A business-rule violation, shown to the user as-is. */
export class ErreurMetier extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErreurMetier";
  }
}

export const formatEuros = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
