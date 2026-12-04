import type { Offre, PartenairePublic, TypeOffre } from "@/app/client/models";
import * as catalogueRepository from "@/app/client/repositories/catalogueRepository";

export const listerOffres = (signal?: AbortSignal) => catalogueRepository.listerOffres(signal);
export const lireOffre = (id: string, signal?: AbortSignal) => catalogueRepository.lireOffre(id, signal);
export const listerPartenaires = (signal?: AbortSignal): Promise<PartenairePublic[]> =>
  catalogueRepository.listerPartenaires(signal);

/** Search is accent-insensitive so "Évian" also matches "evian". */
const normaliser = (valeur: string) => valeur.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function filtrerOffres(offres: Offre[], recherche: string, type: TypeOffre | "TOUT") {
  const terme = normaliser(recherche.trim());
  return offres.filter(
    (offre) =>
      (type === "TOUT" || offre.type === type) &&
      normaliser(`${offre.titre} ${offre.ville}`).includes(terme),
  );
}
