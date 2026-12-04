/**
 * API GATEWAY (ADR-003, step 0): the only address open to the outside.
 * Routing, login check, rate limiting, timeouts, circuit breakers. No business rule here.
 */
import { randomUUID } from "node:crypto";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { pipeline } from "node:stream";
import { config } from "./config.ts";
import { estConnecte } from "./jeton.ts";
import { Disjoncteur, Limiteur } from "./protections.ts";
import { trouverRoute, type Route } from "./routes.ts";

const services = {
  monolithe: { url: new URL(config.monolithe), delaiMs: 30_000, disjoncteur: new Disjoncteur() },
  catalogue: { url: new URL(config.catalogue), delaiMs: 2_000, disjoncteur: new Disjoncteur() },
};
const limiteurs = { api: new Limiteur(config.limites.api), connexion: new Limiteur(config.limites.connexion) };
const agent = new http.Agent({ keepAlive: true });

/** Headers that only concern one connection, or that only the gateway may set. */
const RETIRES = new Set([
  "connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade", "expect",
  "forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip", "x-request-id",
]);
const filtrer = (h: http.IncomingHttpHeaders) => Object.fromEntries(Object.entries(h).filter(([k]) => !RETIRES.has(k)));

function refuser(res: ServerResponse, statut: number, code: string, message: string) {
  if (res.writableEnded) return; // already refused
  if (res.headersSent) return void res.destroy();
  res.writeHead(statut, { "Content-Type": "application/json", "Cache-Control": "private, no-store" });
  res.end(JSON.stringify({ erreur: { code, message } }));
}

/** Sends the request to a service and waits for the start of its answer. */
function appeler(nom: Route["service"], req: IncomingMessage, chemin: string, id: string, res: ServerResponse): Promise<IncomingMessage> {
  const { url, delaiMs, disjoncteur } = services[nom];
  return new Promise((ok, ko) => {
    if (!disjoncteur.autorise()) return ko(new Error(`${nom}: circuit open`));
    let abandon = false; // the visitor left: says nothing about the service
    const echouer = (err: Error) => {
      if (!abandon) disjoncteur.echec();
      ko(err);
    };

    const amont = http.request({
      agent,
      hostname: url.hostname,
      port: url.port,
      method: req.method,
      path: chemin,
      headers: {
        ...filtrer(req.headers),
        "x-request-id": id,
        "x-forwarded-for": req.socket.remoteAddress ?? "",
        "x-forwarded-host": req.headers.host ?? "",
        "x-forwarded-proto": "http",
      },
    });
    amont.setTimeout(delaiMs, () => amont.destroy(new Error(`${nom}: no answer after ${delaiMs} ms`)));
    amont.on("error", echouer);
    amont.on("response", (reponse) => {
      if ([502, 503, 504].includes(reponse.statusCode ?? 0)) {
        reponse.resume();
        return echouer(new Error(`${nom}: ${reponse.statusCode}`));
      }
      disjoncteur.succes();
      ok(reponse);
    });
    res.on("close", () => {
      if (res.writableFinished) return;
      abandon = true;
      amont.destroy();
    });

    if (req.method === "GET" || req.method === "HEAD") return void amont.end();
    let taille = 0;
    req.on("data", (morceau: Buffer) => {
      taille += morceau.length;
      if (taille > config.corpsMax) {
        abandon = true;
        refuser(res, 413, "REQUETE_TROP_GRANDE", "La requête est trop grande.");
        amont.destroy(new Error("body too large"));
      }
    });
    req.pipe(amont);
  });
}

function transmettre(reponse: IncomingMessage, res: ServerResponse, id: string, degrade: boolean) {
  res.writeHead(reponse.statusCode ?? 502, {
    ...filtrer(reponse.headers),
    "x-request-id": id,
    ...(degrade && { "x-reservio-mode": "degrade" }),
  });
  pipeline(reponse, res, () => {}); // a cut connection is already visible to the visitor
}

/** Cleans the address, so that the checks and the service read the same one. Null if it is malformed. */
function lireAdresse(brute: string): { chemin: string; complete: string } | null {
  try {
    const url = new URL(brute.replace(/^\/+/, "/"), "http://gateway");
    const chemin = decodeURIComponent(url.pathname).replace(/\/{2,}/g, "/");
    if (/[\\\0]/.test(chemin) || /(^|\/)\.\.?(\/|$)/.test(chemin)) return null;
    return { chemin: chemin.length > 1 ? chemin.replace(/\/$/, "") : chemin, complete: url.pathname.replace(/\/{2,}/g, "/") + url.search };
  } catch {
    return null;
  }
}

async function traiter(req: IncomingMessage, res: ServerResponse, id: string): Promise<{ service?: string; degrade?: boolean }> {
  const methode = req.method ?? "GET";
  if (req.url === "/sante") {
    res.writeHead(200, { "Content-Type": "application/json" }).end('{"ok":true}');
    return {};
  }
  const adresse = lireAdresse(req.url ?? "/");
  if (!adresse) return (refuser(res, 400, "ADRESSE_INVALIDE", "Adresse invalide."), {});
  const route = trouverRoute(methode, adresse.chemin);
  if (!route) return (refuser(res, 404, "INTROUVABLE", "Adresse inconnue."), {});

  if (route.limite && !limiteurs[route.limite].accepte(req.socket.remoteAddress ?? "")) {
    res.setHeader("Retry-After", "60");
    return (refuser(res, 429, "TROP_DE_REQUETES", "Trop de requêtes. Réessayez dans une minute."), {});
  }
  if (Number(req.headers["content-length"] ?? 0) > config.corpsMax)
    return (refuser(res, 413, "REQUETE_TROP_GRANDE", "La requête est trop grande."), {});
  if (!route.publique && !(await estConnecte(req.headers.cookie)))
    return (refuser(res, 401, "NON_CONNECTE", "Connectez-vous pour continuer."), {});

  try {
    transmettre(await appeler(route.service, req, adresse.complete, id, res), res, id, false);
    return { service: route.service };
  } catch (err) {
    if (route.service !== "catalogue" || res.destroyed) throw err;
    // Degraded mode: the monolith can still search, in PostgreSQL.
    console.error(JSON.stringify({ id, message: "catalogue unavailable, using the monolith", erreur: String(err) }));
    transmettre(await appeler("monolithe", req, adresse.complete, id, res), res, id, true);
    return { service: "monolithe", degrade: true };
  }
}

const serveur = http.createServer(async (req, res) => {
  const debut = performance.now();
  const id = randomUUID();
  let resultat: { service?: string; degrade?: boolean } = {};
  res.on("close", () => {
    console.info(JSON.stringify({
      date: new Date().toISOString(), id, methode: req.method, chemin: req.url?.split("?")[0], statut: res.statusCode,
      ms: Math.round(performance.now() - debut), ...resultat,
    }));
  });
  try {
    resultat = await traiter(req, res, id);
  } catch (err) {
    console.error(JSON.stringify({ id, erreur: String(err) }));
    refuser(res, 503, "SERVICE_INDISPONIBLE", "Service momentanément indisponible. Réessayez dans un instant.");
  }
});

process.on("SIGTERM", () => serveur.close(() => process.exit(0)));
serveur.listen(config.port, () => console.info(`[gateway] listening on ${config.port}`));
