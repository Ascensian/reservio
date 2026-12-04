/** Which service answers a request, and whether it needs a login. Strangler Fig: what isn't extracted goes to the monolith. */
export interface Route {
  service: "monolithe" | "catalogue";
  /** Anything not listed as public needs a valid token. */
  publique: boolean;
  limite: "api" | "connexion" | null;
}

const PUBLIQUES: [methodes: string[], chemin: RegExp][] = [
  [["GET"], /^\/api\/offres(\/[^/]+)?$/],
  [["GET", "POST", "DELETE"], /^\/api\/connexion$/],
  [["POST"], /^\/api\/clients$/],
  [["GET", "POST"], /^\/api\/partenaires$/],
  [["GET"], /^\/api\/sante$/],
];

/** `chemin` is decoded and cleaned. Returns null if the address must not be reachable from outside. */
export function trouverRoute(methode: string, chemin: string): Route | null {
  // The API's real folder in Next.js: the public address is /api (next.config.ts).
  if (/^\/server(\/|$)/i.test(chemin)) return null;
  if (!/^\/api(\/|$)/.test(chemin)) return { service: "monolithe", publique: true, limite: null }; // pages and static files

  const m = methode === "HEAD" ? "GET" : methode;
  const publique = m === "OPTIONS" || PUBLIQUES.some(([methodes, re]) => methodes.includes(m) && re.test(chemin));
  const service = m === "GET" && /^\/api\/offres(\/[^/]+)?$/.test(chemin) ? "catalogue" : "monolithe";
  // Password attempts and account creation.
  const sensible = m === "POST" && /^\/api\/(connexion|clients|partenaires)$/.test(chemin);
  return { service, publique, limite: sensible ? "connexion" : "api" };
}
