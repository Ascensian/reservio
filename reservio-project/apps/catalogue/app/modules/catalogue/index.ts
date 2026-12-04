import type { Offre, TypeOffre } from "@reservio/contracts";
import { offresRepo, type OffreRow } from "./internal";

export type { Offre, TypeOffre } from "@reservio/contracts";

export const TYPES_OFFRE: readonly TypeOffre[] = ["HEBERGEMENT", "ACTIVITE"];

function exigerTypeOffre(type: string | undefined): TypeOffre | undefined {
  if (type === undefined || type === "") return undefined;
  if (type === "HEBERGEMENT" || type === "ACTIVITE") return type;
  throw new ErreurCatalogue("PARAMETRE_INVALIDE", "type doit valoir HEBERGEMENT ou ACTIVITE.");
}

export class ErreurCatalogue extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: 400 | 401 | 404 | 409 | 422 = 400,
  ) {
    super(message);
    this.name = "ErreurCatalogue";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function exigerUuid(valeur: string, champ: string) {
  if (!UUID.test(valeur)) throw new ErreurCatalogue("PARAMETRE_INVALIDE", `${champ} doit être un UUID.`);
  return valeur;
}

const versOffre = (row: OffreRow): Offre => ({
  id: row.id,
  partenaireId: row.partenaire_id,
  type: row.type_offre,
  titre: row.titre,
  ville: row.ville,
  prix: Number(row.prix_nuit_ou_unite),
  actif: row.actif,
  misAJourLe: row.mis_a_jour_le,
});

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
  if (!type) throw new ErreurCatalogue("PARAMETRE_INVALIDE", "type doit valoir HEBERGEMENT ou ACTIVITE.");
  if (!input.titre?.trim()) throw new ErreurCatalogue("PARAMETRE_INVALIDE", "Le titre est obligatoire.");
  if (!input.ville?.trim()) throw new ErreurCatalogue("PARAMETRE_INVALIDE", "La ville est obligatoire.");
  if (typeof input.prix !== "number" || !Number.isFinite(input.prix) || input.prix < 0)
    throw new ErreurCatalogue("PARAMETRE_INVALIDE", "Le prix doit être un nombre positif ou nul.");

  const row = await offresRepo.inserer({
    partenaire_id: input.partenaireId,
    type_offre: type,
    titre: input.titre.trim(),
    ville: input.ville.trim(),
    prix_nuit_ou_unite: Math.round(input.prix * 100) / 100,
  });
  return versOffre(row);
}

export async function lireOffre(id: string): Promise<Offre | null> {
  const row = await offresRepo.parId(exigerUuid(id, "offreId"));
  return row ? versOffre(row) : null;
}

export async function rechercherOffres(filtres: { ville?: string; type?: string } = {}): Promise<Offre[]> {
  const type = exigerTypeOffre(filtres.type);
  return (await offresRepo.rechercher({
    ville: filtres.ville?.trim() || undefined,
    type,
    actifSeulement: true,
  })).map(versOffre);
}

export async function listerOffresDuPartenaire(partenaireId: string): Promise<Offre[]> {
  return (await offresRepo.rechercher({
    partenaireId: exigerUuid(partenaireId, "partenaireId"),
    actifSeulement: false,
  })).map(versOffre);
}

export async function desactiverOffre(offreId: string, partenaireId: string): Promise<Offre> {
  const row = await offresRepo.desactiver(exigerUuid(offreId, "offreId"), exigerUuid(partenaireId, "partenaireId"));
  if (!row) throw new ErreurCatalogue("OFFRE_INTROUVABLE", "Offre introuvable pour ce partenaire.", 404);
  return versOffre(row);
}
