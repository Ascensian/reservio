/**
 * CATALOGUE module, public interface.
 * - Partenaires PUBLISHES offers here ("publie l'offre").
 * - Réservation READS offers here ("lit l'offre").
 */
import { arrondi2, ErreurMetier, exigerUuid } from "../shared/kernel";
import { offresRepo, type OffreRow, type TypeOffre } from "./internal";

export type { TypeOffre };

export interface Offre {
  id: string;
  partenaireId: string;
  type: TypeOffre;
  titre: string;
  ville: string;
  /** Price per night (HEBERGEMENT) or per unit (ACTIVITE), in euros. */
  prix: number;
  actif: boolean;
  misAJourLe: string;
}

const versOffre = (r: OffreRow): Offre => ({
  id: r.id,
  partenaireId: r.partenaire_id,
  type: r.type_offre,
  titre: r.titre,
  ville: r.ville,
  prix: Number(r.prix_nuit_ou_unite),
  actif: r.actif,
  misAJourLe: r.mis_a_jour_le,
});

export const TYPES_OFFRE: readonly TypeOffre[] = ["HEBERGEMENT", "ACTIVITE"];

export interface PublicationOffre {
  partenaireId: string;
  type: TypeOffre;
  titre: string;
  ville: string;
  prix: number;
}

export async function publierOffre(input: PublicationOffre): Promise<Offre> {
  exigerUuid(input.partenaireId, "partenaireId");
  if (!TYPES_OFFRE.includes(input.type))
    throw new ErreurMetier("PARAMETRE_INVALIDE", "type doit valoir HEBERGEMENT ou ACTIVITE.");
  if (!input.titre?.trim()) throw new ErreurMetier("PARAMETRE_INVALIDE", "Le titre est obligatoire.");
  if (!input.ville?.trim()) throw new ErreurMetier("PARAMETRE_INVALIDE", "La ville est obligatoire.");
  if (typeof input.prix !== "number" || !Number.isFinite(input.prix) || input.prix < 0)
    throw new ErreurMetier("PARAMETRE_INVALIDE", "Le prix doit être un nombre positif ou nul.");

  return versOffre(
    await offresRepo.inserer({
      partenaire_id: input.partenaireId,
      type_offre: input.type,
      titre: input.titre.trim(),
      ville: input.ville.trim(),
      prix_nuit_ou_unite: arrondi2(input.prix),
    }),
  );
}

export async function desactiverOffre(offreId: string, partenaireId: string): Promise<Offre> {
  const r = await offresRepo.desactiver(exigerUuid(offreId, "offreId"), exigerUuid(partenaireId, "partenaireId"));
  if (!r) throw new ErreurMetier("OFFRE_INTROUVABLE", "Offre introuvable pour ce partenaire.", 404);
  return versOffre(r);
}

/** "lit l'offre" (Réservation): only active offers can be booked. */
export async function lireOffreReservable(offreId: string): Promise<Offre | null> {
  const r = await offresRepo.parId(exigerUuid(offreId, "offreId"));
  return r && r.actif ? versOffre(r) : null;
}

/** Any offer, including deactivated ones (history, display of past bookings). */
export async function lireOffre(offreId: string): Promise<Offre | null> {
  const r = await offresRepo.parId(exigerUuid(offreId, "offreId"));
  return r ? versOffre(r) : null;
}

export async function rechercherOffres(f: { ville?: string; type?: TypeOffre } = {}): Promise<Offre[]> {
  if (f.type && !TYPES_OFFRE.includes(f.type))
    throw new ErreurMetier("PARAMETRE_INVALIDE", "type doit valoir HEBERGEMENT ou ACTIVITE.");
  return (await offresRepo.rechercher({ ...f, actifSeulement: true })).map(versOffre);
}

export async function listerOffresDuPartenaire(partenaireId: string): Promise<Offre[]> {
  return (await offresRepo.rechercher({ partenaireId: exigerUuid(partenaireId, "partenaireId"), actifSeulement: false })).map(versOffre);
}
