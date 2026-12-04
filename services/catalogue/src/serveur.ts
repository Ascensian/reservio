/**
 * CATALOGUE service (ADR-003, step 1): the search, on its own database (Elasticsearch).
 * Same requests and answers as GET /api/offres in the monolith, which takes over if this service is down.
 */
import http from "node:http";
import { suivreEvenements } from "./evenements.ts";
import { creerIndex, lireOffre, rechercher, verifierIndex, type Criteres } from "./index-offres.ts";

const PORT = Number(process.env.PORT ?? 4001);
const NUITS_MAX = 30;

class Erreur extends Error {
  statut: number;
  code: string;
  constructor(statut: number, code: string, message: string) {
    super(message);
    this.statut = statut;
    this.code = code;
  }
}
const invalide = (message: string, code = "PARAMETRE_INVALIDE") => new Erreur(400, code, message);

function jour(valeur: string, champ: string): number {
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(valeur) ? Date.parse(`${valeur}T00:00:00Z`) : NaN;
  if (Number.isNaN(ms) || iso(ms) !== valeur) throw invalide(`${champ} doit être une date AAAA-MM-JJ.`);
  return ms;
}
const JOUR_MS = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function prix(valeur: string | null, champ: string): number | undefined {
  if (!valeur) return undefined;
  const n = Number(valeur);
  if (!Number.isFinite(n) || n < 0) throw invalide(`${champ} doit être un nombre positif ou nul.`);
  return n;
}

function nuits(debut: string | null, fin: string | null): string[] | undefined {
  if (fin && !debut) throw invalide("dateFin demande aussi dateDebut.", "DATES_INVALIDES");
  if (!debut) return undefined;
  const d = jour(debut, "dateDebut");
  const nombre = fin ? (jour(fin, "dateFin") - d) / JOUR_MS : 1;
  if (nombre < 1) throw invalide("La date de fin doit être après la date de début.", "DATES_INVALIDES");
  if (nombre > NUITS_MAX) throw invalide(`La recherche couvre au maximum ${NUITS_MAX} nuits.`, "DATES_INVALIDES");
  return Array.from({ length: nombre }, (_, i) => iso(d + i * JOUR_MS));
}

function criteres(p: URLSearchParams): Criteres {
  const type = p.get("type") || undefined;
  if (type && type !== "HEBERGEMENT" && type !== "ACTIVITE") throw invalide("type doit valoir HEBERGEMENT ou ACTIVITE.");
  return {
    q: p.get("q")?.trim() || undefined,
    ville: p.get("ville")?.trim() || undefined,
    type,
    prixMin: prix(p.get("prixMin"), "prixMin"),
    prixMax: prix(p.get("prixMax"), "prixMax"),
    nuits: nuits(p.get("dateDebut"), p.get("dateFin")),
  };
}

async function repondre(methode: string, url: URL): Promise<unknown> {
  if (methode !== "GET" && methode !== "HEAD") throw new Erreur(405, "METHODE_INTERDITE", "Ce service ne fait que lire.");
  if (url.pathname === "/sante") {
    await verifierIndex();
    return { ok: true };
  }
  if (url.pathname === "/api/offres") return rechercher(criteres(url.searchParams));
  const id = /^\/api\/offres\/([^/]+)$/.exec(url.pathname)?.[1];
  if (id) {
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw invalide("offreId doit être un UUID.");
    const offre = await lireOffre(id.toLowerCase());
    if (offre) return offre;
    throw new Erreur(404, "OFFRE_INTROUVABLE", "Offre introuvable.");
  }
  throw new Erreur(404, "INTROUVABLE", "Adresse inconnue.");
}

const serveur = http.createServer(async (req, res) => {
  let statut = 200;
  let corps: unknown;
  try {
    corps = await repondre(req.method ?? "GET", new URL(req.url ?? "/", "http://catalogue"));
  } catch (err) {
    const connue = err instanceof Erreur;
    if (!connue) console.error(`[catalogue] ${req.headers["x-request-id"] ?? ""}`, err);
    statut = connue ? err.statut : 503;
    corps = {
      erreur: connue
        ? { code: err.code, message: err.message }
        : { code: "SERVICE_INDISPONIBLE", message: "La recherche est momentanément indisponible." },
    };
  }
  res.writeHead(statut, { "Content-Type": "application/json", "Cache-Control": "private, no-store" });
  res.end(JSON.stringify(corps));
});

async function demarrer() {
  for (;;) {
    try {
      await creerIndex();
      break;
    } catch (err) {
      console.error("[catalogue] Elasticsearch unavailable, new try in 3 s:", err instanceof Error ? err.message : err);
      await new Promise((ok) => setTimeout(ok, 3_000));
    }
  }
  void suivreEvenements();
  serveur.listen(PORT, () => console.info(`[catalogue] listening on ${PORT}`));
}

process.on("SIGTERM", () => serveur.close(() => process.exit(0)));
await demarrer();
