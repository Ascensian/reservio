/**
 * The only way the frontend reaches data: the REST API (docs/API.md).
 * Never import Supabase or a module's code here; `import type` from a module's public index is fine.
 */
import type { ResultatPaiementReservation } from "@/modules/reservation";

export class ApiErreur extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiErreur";
  }
}

let prevenirDeconnexion = () => {};
/** Called when the API answers that nobody is logged in any more. */
export const quandDeconnecte = (f: () => void) => {
  prevenirDeconnexion = f;
};

async function appeler<T>(chemin: string, init: RequestInit = {}, statutsAcceptes: number[] = []): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${chemin}`, init);
  } catch (err) {
    if (init.signal?.aborted) throw err;
    throw new ApiErreur("RESEAU", "Connexion impossible. Vérifiez votre réseau, puis réessayez.", 0);
  }
  const corps: unknown = await res.json().catch(() => null);
  if (res.ok || statutsAcceptes.includes(res.status)) return corps as T;
  const erreur = (corps as { erreur?: { code: string; message: string } } | null)?.erreur;
  if (erreur?.code === "NON_CONNECTE") prevenirDeconnexion();
  throw new ApiErreur(erreur?.code ?? "INCONNUE", erreur?.message ?? "Une erreur est survenue. Réessayez.", res.status);
}

export const lire = <T,>(chemin: string, signal?: AbortSignal) => appeler<T>(chemin, { signal });

export const envoyer = <T,>(chemin: string, corps?: object) =>
  appeler<T>(chemin, {
    method: "POST",
    ...(corps && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }),
  });

export const supprimer = <T,>(chemin: string) => appeler<T>(chemin, { method: "DELETE" });

/** 402 = payment refused: a normal answer, with the reason in `paiement.motif`. */
export const payer = (reservationId: string) =>
  appeler<ResultatPaiementReservation>(`/reservations/${reservationId}/paiement`, { method: "POST" }, [402]);

export const messageErreur = (err: unknown) =>
  err instanceof ApiErreur ? err.message : "Une erreur est survenue. Réessayez.";
