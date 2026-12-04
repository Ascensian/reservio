/**
 * Démonstration du rate limiting de l'API Gateway (k6) :
 *   docker compose --profile outils run --rm k6 run /scripts/rate-limit.js
 *
 * Un seul client (une seule adresse IP) envoie 400 requêtes le plus vite possible.
 * Limite par défaut : 300 requêtes / minute / IP (RATE_LIMIT_MAX) -> les suivantes reçoivent 429.
 */
import http from "k6/http";
import { check } from "k6";
import { Counter } from "k6/metrics";

const BASE = __ENV.BASE_URL || "http://localhost:8000";
const acceptees = new Counter("requetes_acceptees_200");
const refusees = new Counter("requetes_refusees_429");

export const options = {
  scenarios: { rafale: { executor: "shared-iterations", vus: 10, iterations: 400, maxDuration: "1m" } },
  thresholds: { requetes_refusees_429: ["count>0"] },
};

export default function () {
  const r = http.get(`${BASE}/api/offres`, { headers: { "X-Forwarded-For": "10.99.99.99" } });
  if (r.status === 200) acceptees.add(1);
  if (r.status === 429) refusees.add(1);
  check(r, {
    "200 ou 429 (jamais d'erreur serveur)": (x) => x.status === 200 || x.status === 429,
    "429 au format d'erreur Réservio": (x) => x.status !== 429 || x.json("erreur.code") === "TROP_DE_REQUETES",
  });
}

export function handleSummary(data) {
  const ok = data.metrics.requetes_acceptees_200?.values.count ?? 0;
  const ko = data.metrics.requetes_refusees_429?.values.count ?? 0;
  return {
    stdout: `\n  Rate limiting : ${ok} requêtes acceptées, ${ko} refusées (429 TROP_DE_REQUETES)\n\n`,
  };
}
