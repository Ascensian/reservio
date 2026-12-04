/**
 * Benchmark Réservio V2 (k6), à lancer en direct pendant la soutenance :
 *   docker compose --profile outils run --rm k6 run /scripts/benchmark.js
 *   (plus court : ... run -e DUREE=20s /scripts/benchmark.js)
 *
 * Trois profils d'utilisateurs, tous via l'API Gateway :
 *   - visiteurs  : recherche dans le catalogue (lecture intensive, ratio 100:1 de la spec)
 *   - clients    : connectés (JWT), consultent leurs réservations et leurs messages
 *   - reservants : créent puis annulent une réservation (écritures, R1 en base)
 * Chaque utilisateur virtuel a sa propre adresse (X-Forwarded-For) : le rate limiting par IP
 * de la passerelle s'applique comme pour de vrais clients distincts.
 */
import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Trend } from "k6/metrics";

const BASE = __ENV.BASE_URL || "http://localhost:8000";
const DUREE = __ENV.DUREE || "1m";
const VILLES = ["", "Saint-Malo", "Villard", "Autrans", "Annecy", "Paris"];

const limites = new Counter("reponses_429_rate_limit");
const dureeRecherche = new Trend("duree_recherche_catalogue", true);
const dureeReservation = new Trend("duree_creation_reservation", true);

export const options = {
  scenarios: {
    visiteurs: {
      executor: "ramping-vus",
      exec: "visiteur",
      startVUs: 0,
      stages: [
        { duration: "15s", target: 50 },
        { duration: DUREE, target: 50 },
        { duration: "10s", target: 0 },
      ],
    },
    clients: { executor: "constant-vus", exec: "client", vus: 10, duration: DUREE, startTime: "5s" },
    reservants: { executor: "constant-vus", exec: "reservant", vus: 5, duration: DUREE, startTime: "5s" },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{scenario:visiteurs}": ["p(95)<500"],
    "http_req_duration{scenario:clients}": ["p(95)<800"],
    duree_creation_reservation: ["p(95)<1500"],
    checks: ["rate>0.99"],
  },
};

const ipDe = (vu) => `10.${(vu >> 16) & 255}.${(vu >> 8) & 255}.${vu & 255}`;
const entetes = (jeton) => ({
  "Content-Type": "application/json",
  "X-Forwarded-For": ipDe(__VU),
  ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
});

function connexion(email) {
  const r = http.post(`${BASE}/api/auth/connexion`, JSON.stringify({ email, password: "Reservio123!" }), {
    headers: { "Content-Type": "application/json", "X-Forwarded-For": `10.250.0.${Math.floor(Math.random() * 250)}` },
  });
  if (r.status !== 200) throw new Error(`connexion ${email} impossible : ${r.status} ${r.body}`);
  return r.json("accessToken");
}

export function setup() {
  const sante = http.get(`${BASE}/health`);
  if (sante.status !== 200) throw new Error(`La plateforme n'est pas prête : ${sante.body}`);
  // Jetons valables 1 h : un par profil suffit pour le benchmark.
  return { camille: connexion("camille.martin@example.com"), leo: connexion("leo.bernard@example.com") };
}

const compter429 = (r) => r.status === 429 && limites.add(1);

export function visiteur() {
  const ville = VILLES[Math.floor(Math.random() * VILLES.length)];
  const r = http.get(`${BASE}/api/offres${ville ? `?ville=${encodeURIComponent(ville)}` : ""}`, { headers: entetes(), tags: { name: "GET /api/offres" } });
  compter429(r);
  dureeRecherche.add(r.timings.duration);
  check(r, { "catalogue : 200": (x) => x.status === 200 });
  if (r.status === 200 && Math.random() < 0.5) {
    const offres = r.json();
    if (offres.length) {
      const d = http.get(`${BASE}/api/offres/${offres[0].id}`, { headers: entetes(), tags: { name: "GET /api/offres/{id}" } });
      check(d, { "détail offre : 200": (x) => x.status === 200 });
    }
  }
  sleep(0.5 + Math.random());
}

export function client(jetons) {
  const h = { headers: entetes(jetons.camille) };
  const r = http.get(`${BASE}/api/reservations/mes-reservations`, { ...h, tags: { name: "GET /api/reservations/mes-reservations" } });
  compter429(r);
  check(r, { "mes réservations : 200": (x) => x.status === 200 });
  const m = http.get(`${BASE}/api/notifications/mes-messages`, { ...h, tags: { name: "GET /api/notifications/mes-messages" } });
  check(m, { "mes messages : 200": (x) => x.status === 200 });
  sleep(1);
}

/** Crée une réservation sur une date unique (très loin dans le futur) puis l'annule : aucune pollution durable. */
export function reservant(jetons) {
  const h = { headers: entetes(jetons.leo) };
  const jour = new Date(Date.UTC(2030, 0, 1) + (__VU * 100000 + __ITER) * 86400000).toISOString().slice(0, 10);
  const c = http.post(
    `${BASE}/api/reservations`,
    JSON.stringify({ offreId: "aaaaaaaa-0000-0000-0000-000000000003", dateDebut: jour }),
    { ...h, tags: { name: "POST /api/reservations" } },
  );
  compter429(c);
  dureeReservation.add(c.timings.duration);
  const ok = check(c, { "réservation créée : 201": (x) => x.status === 201 });
  if (ok) {
    const a = http.post(`${BASE}/api/reservations/${c.json("id")}/annulation`, null, { ...h, tags: { name: "POST /api/reservations/{id}/annulation" } });
    check(a, { "annulation : 200": (x) => x.status === 200 });
  }
  sleep(1);
}
