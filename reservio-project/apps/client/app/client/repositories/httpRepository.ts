import type { ResultatPaiementReservation } from "@/app/client/models";
import { ApiErreur } from "@/app/client/models/apiError";

async function appeler<T>(chemin: string, init: RequestInit = {}, statutsAcceptes: number[] = []): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${chemin}`, { ...init, credentials: "include" });
  } catch (err) {
    if (init.signal?.aborted) throw err;
    throw new ApiErreur("RESEAU", "Connexion impossible. Vérifiez votre réseau, puis réessayez.", 0);
  }
  const corps: unknown = await res.json().catch(() => null);
  if (res.ok || statutsAcceptes.includes(res.status)) return corps as T;
  const erreur = (corps as { erreur?: { code: string; message: string } } | null)?.erreur;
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

