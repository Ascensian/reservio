import type { Offre, TypeOffre } from "@reservio/contracts";
import { ErreurMetier } from "../shared/kernel";

type ErreurApi = { erreur?: { code?: string; message?: string } };
type OptionsAppel = { method?: "GET" | "POST" | "DELETE"; body?: object };

function urlService(chemin: string) {
  const base = process.env.CATALOGUE_SERVICE_URL;
  if (!base) throw new ErreurMetier("CATALOGUE_INDISPONIBLE", "CATALOGUE_SERVICE_URL n’est pas configurée.", 503);
  try {
    const url = new URL(base);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Protocole invalide.");
    const separateur = chemin.indexOf("?");
    url.pathname = `/api${separateur < 0 ? chemin : chemin.slice(0, separateur)}`;
    url.search = separateur < 0 ? "" : chemin.slice(separateur);
    return url;
  } catch (error) {
    console.error("[catalogue-client] CATALOGUE_SERVICE_URL invalide.", error);
    throw new ErreurMetier("CATALOGUE_INDISPONIBLE", "L’URL du service Catalogue est invalide.", 503);
  }
}

function statutApi(status: number): 400 | 401 | 403 | 404 | 409 | 422 | 503 {
  if ([400, 401, 403, 404, 409, 422].includes(status)) {
    return status as 400 | 401 | 403 | 404 | 409 | 422;
  }
  return 503;
}

async function appeler<T>(chemin: string, options: OptionsAppel = {}): Promise<T> {
  const token = process.env.CATALOGUE_SERVICE_TOKEN;
  if (!token) {
    throw new ErreurMetier("CATALOGUE_INDISPONIBLE", "CATALOGUE_SERVICE_TOKEN n’est pas configuré.", 503);
  }

  let response: Response;
  try {
    response = await fetch(urlService(chemin), {
      method: options.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    if (error instanceof ErreurMetier) throw error;
    console.error("[catalogue-client] Service Catalogue inaccessible.", error);
    throw new ErreurMetier("CATALOGUE_INDISPONIBLE", "Le service Catalogue est temporairement indisponible.", 503);
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    console.error("[catalogue-client] Réponse JSON invalide du service Catalogue.", error);
    throw new ErreurMetier("REPONSE_CATALOGUE_INVALIDE", "Réponse invalide du service Catalogue.", 503);
  }

  if (!response.ok) {
    const erreur = body as ErreurApi;
    throw new ErreurMetier(
      erreur.erreur?.code ?? "ERREUR_CATALOGUE",
      erreur.erreur?.message ?? "Une erreur est survenue dans le service Catalogue.",
      statutApi(response.status),
    );
  }
  return body as T;
}

export const offresRepo = {
  inserer: (offre: { partenaireId: string; type: TypeOffre; titre: string; ville: string; prix: number }) =>
    appeler<Offre>(`/partenaires/${offre.partenaireId}/offres`, {
      method: "POST",
      body: { type: offre.type, titre: offre.titre, ville: offre.ville, prix: offre.prix },
    }),

  parId: (id: string) => appeler<Offre>(`/offres/${id}`),

  rechercher: (filtres: { ville?: string; type?: TypeOffre }) => {
    const params = new URLSearchParams();
    if (filtres.ville) params.set("ville", filtres.ville);
    if (filtres.type) params.set("type", filtres.type);
    const query = params.size ? `?${params}` : "";
    return appeler<Offre[]>(`/offres${query}`);
  },

  pourPartenaire: (partenaireId: string) => appeler<Offre[]>(`/partenaires/${partenaireId}/offres`),

  desactiver: (offreId: string, partenaireId: string) =>
    appeler<Offre>(`/partenaires/${partenaireId}/offres/${offreId}`, { method: "DELETE" }),

  async verifierSante() {
    try {
      const base = process.env.CATALOGUE_SERVICE_URL;
      if (!base) return false;
      const response = await fetch(new URL("/api/sante", base), {
        cache: "no-store",
        signal: AbortSignal.timeout(3_000),
      });
      if (!response.ok) return false;
      const body: unknown = await response.json();
      return typeof body === "object" && body !== null && "ok" in body && body.ok === true;
    } catch (error) {
      console.error("[catalogue-client] Vérification du service Catalogue échouée.", error);
      return false;
    }
  },
};
