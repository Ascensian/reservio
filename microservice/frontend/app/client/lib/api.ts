/**
 * Le seul chemin du front vers les données : l'API Gateway (/api/*, relayé par Next.js).
 * Ajoute le JWT Keycloak à chaque appel et le rafraîchit une fois s'il a expiré.
 */
import { ecrireAuth, lireAuth, type Auth } from "./jetons";
import type { ResultatPaiementReservation } from "./types";

export class ApiErreur extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiErreur";
    this.code = code;
    this.status = status;
  }
}

let rafraichissement: Promise<boolean> | null = null;

/** Échange le refreshToken contre de nouveaux jetons (une seule requête même si plusieurs appels échouent). */
function rafraichir(): Promise<boolean> {
  rafraichissement ??= (async () => {
    const auth = lireAuth();
    if (!auth) return false;
    try {
      const res = await fetch("/api/auth/rafraichir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: auth.refreshToken }),
      });
      if (!res.ok) {
        ecrireAuth(null);
        return false;
      }
      ecrireAuth((await res.json()) as Auth);
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    rafraichissement = null;
  });
  return rafraichissement;
}

async function appeler<T>(chemin: string, init: RequestInit = {}, statutsAcceptes: number[] = [], dejaRafraichi = false): Promise<T> {
  const auth = lireAuth();
  const headers = new Headers(init.headers);
  if (auth) headers.set("Authorization", `Bearer ${auth.accessToken}`);
  let res: Response;
  try {
    res = await fetch(`/api${chemin}`, { ...init, headers });
  } catch (err) {
    if (init.signal?.aborted) throw err;
    throw new ApiErreur("RESEAU", "Connexion impossible. Vérifiez votre réseau, puis réessayez.", 0);
  }
  const corps: unknown = await res.json().catch(() => null);
  if (res.ok || statutsAcceptes.includes(res.status)) return corps as T;
  const erreur = (corps as { erreur?: { code: string; message: string } } | null)?.erreur;

  if (res.status === 401 && auth && !dejaRafraichi && (erreur?.code === "JETON_EXPIRE" || erreur?.code === "JETON_INVALIDE")) {
    if (await rafraichir()) return appeler<T>(chemin, init, statutsAcceptes, true);
  }
  if (res.status === 429)
    throw new ApiErreur("TROP_DE_REQUETES", "Trop de requêtes : patientez un instant, puis réessayez.", 429);
  throw new ApiErreur(erreur?.code ?? "INCONNUE", erreur?.message ?? "Une erreur est survenue. Réessayez.", res.status);
}

export const lire = <T,>(chemin: string, signal?: AbortSignal) => appeler<T>(chemin, { signal });

const avecCorps = (method: string, corps?: object): RequestInit => ({
  method,
  ...(corps && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }),
});

export const envoyer = <T,>(chemin: string, corps?: object) => appeler<T>(chemin, avecCorps("POST", corps));
export const modifier = <T,>(chemin: string, corps: object) => appeler<T>(chemin, avecCorps("PATCH", corps));
export const supprimer = <T,>(chemin: string) => appeler<T>(chemin, { method: "DELETE" });

/** 402 = paiement refusé : une réponse normale, avec le motif dans `paiement.motif`. */
export const payer = (reservationId: string) =>
  appeler<ResultatPaiementReservation>(`/reservations/${reservationId}/paiement`, { method: "POST" }, [402]);

export const messageErreur = (err: unknown) =>
  err instanceof ApiErreur ? err.message : "Une erreur est survenue. Réessayez.";
