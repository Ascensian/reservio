const entetesDeSaut = [
  "connection",
  "host",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
];

function retirerEntetesDeSaut(entetes: Headers) {
  const valeursConnection = entetes.get("connection");
  for (const nom of valeursConnection?.split(",") ?? []) {
    entetes.delete(nom.trim());
  }
  for (const nom of entetesDeSaut) entetes.delete(nom);
}

type ContexteRoute = {
  params: Promise<{ path: string[] }>;
};

function repondreErreur(code: string, message: string, status: number) {
  return Response.json({ erreur: { code, message } }, { status });
}

async function relayer(request: Request, contexte: ContexteRoute): Promise<Response> {
  const cible = process.env.API_GATEWAY_TARGET_URL;
  if (!cible) {
    return repondreErreur("PASSERELLE_NON_CONFIGUREE", "La passerelle API n’est pas configurée.", 500);
  }

  const { path } = await contexte.params;
  const urlEntrante = new URL(request.url);
  let urlCible: URL;
  try {
    urlCible = new URL(cible);
    if (urlCible.protocol !== "http:" && urlCible.protocol !== "https:") {
      throw new Error("Le protocole de la cible API doit être HTTP ou HTTPS.");
    }
  } catch (error) {
    console.error("[api-gateway] API_GATEWAY_TARGET_URL invalide.", error);
    return repondreErreur("PASSERELLE_MAL_CONFIGUREE", "La cible de la passerelle API est invalide.", 500);
  }

  const prefixe = urlCible.pathname.replace(/\/+$/, "");
  const chemin = path.map((segment) => encodeURIComponent(segment)).join("/");
  urlCible.pathname = `${prefixe}/api/${chemin}`;
  urlCible.search = urlEntrante.search;
  urlCible.hash = "";

  const entetesRequete = new Headers(request.headers);
  retirerEntetesDeSaut(entetesRequete);
  entetesRequete.delete("content-length");

  let reponseAmont: Response;
  try {
    reponseAmont = await fetch(urlCible, {
      method: request.method,
      headers: entetesRequete,
      ...(request.method === "GET" || request.method === "HEAD"
        ? {}
        : { body: await request.arrayBuffer() }),
      cache: "no-store",
      redirect: "manual",
    });
  } catch (error) {
    console.error("[api-gateway] Échec de la requête vers le serveur monolithique.", error);
    return repondreErreur("SERVEUR_INDISPONIBLE", "Le serveur de l’API est temporairement indisponible.", 502);
  }

  const entetesReponse = new Headers(reponseAmont.headers);
  retirerEntetesDeSaut(entetesReponse);
  entetesReponse.delete("content-encoding");
  entetesReponse.delete("content-length");

  return new Response(reponseAmont.body, {
    status: reponseAmont.status,
    statusText: reponseAmont.statusText,
    headers: entetesReponse,
  });
}

export const GET = relayer;
export const POST = relayer;
export const DELETE = relayer;
export const OPTIONS = relayer;
