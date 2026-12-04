import { ErreurMetier, arrondi2, exigerUuid } from "../shared/kernel";
import type { Offre, TypeOffre } from "@reservio/contracts";
import { offresRepo } from "./internal";

export type { Offre, TypeOffre } from "@reservio/contracts";

export const TYPES_OFFRE: readonly TypeOffre[] = ["HEBERGEMENT", "ACTIVITE"];

function exigerTypeOffre(type: string | undefined): TypeOffre | undefined {
  if (type === undefined || type === "") return undefined;
  if (type === "HEBERGEMENT" || type === "ACTIVITE") return type;
  throw new ErreurMetier("PARAMETRE_INVALIDE", "type doit valoir HEBERGEMENT ou ACTIVITE.");
}

export interface PublicationOffre {
  partenaireId: string;
  type: string;
  titre: string;
  ville: string;
  prix: number;
}

export async function publierOffre(input: PublicationOffre): Promise<Offre> {
  exigerUuid(input.partenaireId, "partenaireId");
  const type = exigerTypeOffre(input.type);
  if (!type) throw new ErreurMetier("PARAMETRE_INVALIDE", "type doit valoir HEBERGEMENT ou ACTIVITE.");
  if (!input.titre?.trim()) throw new ErreurMetier("PARAMETRE_INVALIDE", "Le titre est obligatoire.");
  if (!input.ville?.trim()) throw new ErreurMetier("PARAMETRE_INVALIDE", "La ville est obligatoire.");
  if (typeof input.prix !== "number" || !Number.isFinite(input.prix) || input.prix < 0)
    throw new ErreurMetier("PARAMETRE_INVALIDE", "Le prix doit être un nombre positif ou nul.");

  return offresRepo.inserer({
    partenaireId: input.partenaireId,
    type,
    titre: input.titre.trim(),
    ville: input.ville.trim(),
    prix: arrondi2(input.prix),
  });
}

export async function desactiverOffre(offreId: string, partenaireId: string): Promise<Offre> {
  return offresRepo.desactiver(exigerUuid(offreId, "offreId"), exigerUuid(partenaireId, "partenaireId"));
}

export async function lireOffreReservable(offreId: string): Promise<Offre | null> {
  const offre = await lireOffre(offreId);
  return offre?.actif ? offre : null;
}

export async function lireOffre(offreId: string): Promise<Offre | null> {
  try {
    return await offresRepo.parId(exigerUuid(offreId, "offreId"));
  } catch (error) {
    if (error instanceof ErreurMetier && error.status === 404) return null;
    throw error;
  }
}

export async function rechercherOffres(filtres: { ville?: string; type?: TypeOffre | string } = {}): Promise<Offre[]> {
  const type = exigerTypeOffre(filtres.type);
  return offresRepo.rechercher({ ville: filtres.ville, type });
}

export async function listerOffresDuPartenaire(partenaireId: string): Promise<Offre[]> {
  return offresRepo.pourPartenaire(exigerUuid(partenaireId, "partenaireId"));
}

export async function verifierSante(): Promise<boolean> {
  return offresRepo.verifierSante();
}
