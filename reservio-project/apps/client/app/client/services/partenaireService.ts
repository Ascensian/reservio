import * as partenaireRepository from "@/app/client/repositories/partenaireRepository";
import type { Reversement, TypeOffre } from "@/app/client/models";

export const lireCompte = partenaireRepository.lireCompte;
export const listerOffres = partenaireRepository.listerOffres;
export const listerReversements = partenaireRepository.listerReversements;
export const retirerOffre = partenaireRepository.retirerOffre;

export function publierOffre(
  partenaireId: string,
  details: { type: TypeOffre; titre: string; ville: string; prix: string },
) {
  return partenaireRepository.publierOffre(partenaireId, { ...details, prix: Number(details.prix) });
}

export function totalReversementsAvenir(reversements: Reversement[] = []) {
  return reversements
    .filter((reversement) => reversement.statut === "PLANIFIE")
    .reduce((total, reversement) => total + reversement.montantNetPartenaire, 0);
}
