/**
 * Appels HTTP synchrones entre services, sur le réseau privé Docker (jamais via Internet).
 *  - délai maximal par appel (5 s par défaut) : un service lent ne bloque pas les autres
 *  - un nouvel essai pour les lectures (GET)
 *  - disjoncteur (circuit breaker) : après 5 échecs de suite, le service cible est considéré
 *    indisponible pendant 15 s et les appels échouent tout de suite (503), sans l'attendre.
 */
import { ErreurMetier, type StatutHttp } from "./kernel.ts";

interface Disjoncteur {
  echecs: number;
  ouvertJusqua: number;
}
const disjoncteurs = new Map<string, Disjoncteur>();
const SEUIL = 5;
const PAUSE_MS = 15_000;

export interface OptionsAppel {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  corps?: unknown;
  timeoutMs?: number;
}

export async function appeler<T>(service: string, base: string, chemin: string, o: OptionsAppel = {}): Promise<T> {
  const method = o.method ?? "GET";
  const d = disjoncteurs.get(base) ?? { echecs: 0, ouvertJusqua: 0 };
  disjoncteurs.set(base, d);
  if (d.ouvertJusqua > Date.now())
    throw new ErreurMetier("SERVICE_INDISPONIBLE", `Le service ${service} est momentanément indisponible.`, 503);

  const essais = method === "GET" ? 2 : 1;
  let derniere: unknown;
  for (let i = 0; i < essais; i++) {
    let res: Response;
    try {
      res = await fetch(base + chemin, {
        method,
        headers: o.corps === undefined ? {} : { "content-type": "application/json" },
        body: o.corps === undefined ? undefined : JSON.stringify(o.corps),
        signal: AbortSignal.timeout(o.timeoutMs ?? 5_000),
      });
    } catch (e) {
      derniere = e;
      continue;
    }
    const corps = (await res.json().catch(() => null)) as { erreur?: { code: string; message: string } } | null;
    if (res.status >= 500) {
      derniere = new Error(`${service} a répondu ${res.status}`);
      continue;
    }
    d.echecs = 0;
    if (!res.ok)
      throw new ErreurMetier(corps?.erreur?.code ?? "ERREUR_SERVICE", corps?.erreur?.message ?? `${service} : ${res.status}`, res.status as StatutHttp);
    return corps as T;
  }

  d.echecs++;
  if (d.echecs >= SEUIL) {
    d.ouvertJusqua = Date.now() + PAUSE_MS;
    console.warn(`[appels] disjoncteur ouvert pour ${service} pendant ${PAUSE_MS / 1000} s`);
  }
  console.error(`[appels] ${method} ${service}${chemin} a échoué`, derniere);
  throw new ErreurMetier("SERVICE_INDISPONIBLE", `Le service ${service} ne répond pas.`, 503);
}
