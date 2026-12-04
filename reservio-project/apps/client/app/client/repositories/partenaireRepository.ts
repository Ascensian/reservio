import type { Offre, Partenaire, Reversement, TypeOffre } from "@/app/client/models";
import { envoyer, lire, supprimer } from "./httpRepository";

export const listerOffres = (partenaireId: string, signal?: AbortSignal) =>
  lire<Offre[]>(`/partenaires/${partenaireId}/offres`, signal);

export const listerReversements = (partenaireId: string, signal?: AbortSignal) =>
  lire<Reversement[]>(`/partenaires/${partenaireId}/reversements`, signal);

export const lireCompte = (partenaireId: string, signal?: AbortSignal) =>
  lire<Partenaire>(`/partenaires/${partenaireId}`, signal);

export const publierOffre = (
  partenaireId: string,
  details: { type: TypeOffre; titre: string; ville: string; prix: number },
) => envoyer<Offre>(`/partenaires/${partenaireId}/offres`, details);

export const retirerOffre = (partenaireId: string, offreId: string) =>
  supprimer<Offre>(`/partenaires/${partenaireId}/offres/${offreId}`);
