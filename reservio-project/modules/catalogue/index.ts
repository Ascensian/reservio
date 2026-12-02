/**
 * CATALOGUE module, public interface.
 * - Partenaires PUBLISHES offers here ("publie l'offre").
 * - Réservation READS offers here ("lit l'offre").
 */
import { ErreurMetier, newId, nowIso } from "../shared/kernel";
import { offresTable, type OffreRecord, type StatutOffre } from "./internal";

export type { StatutOffre };

/** Read-only view handed out to other modules (a copy, never the stored record). */
export type Offre = Readonly<OffreRecord>;

export interface PublicationOffre {
  partenaireId: string;
  titre: string;
  ville: string;
  description: string;
  prixNuitCents: number;
  capaciteMax: number;
}

export function publierOffre(input: PublicationOffre): Offre {
  if (!input.titre.trim()) throw new ErreurMetier("Le titre de l'offre est obligatoire.");
  if (!input.ville.trim()) throw new ErreurMetier("La ville est obligatoire.");
  if (!Number.isInteger(input.prixNuitCents) || input.prixNuitCents <= 0)
    throw new ErreurMetier("Le prix par nuit doit être positif.");
  if (!Number.isInteger(input.capaciteMax) || input.capaciteMax < 1 || input.capaciteMax > 20)
    throw new ErreurMetier("La capacité doit être comprise entre 1 et 20 voyageurs.");

  const offre: OffreRecord = {
    id: newId("off"),
    ...input,
    titre: input.titre.trim(),
    ville: input.ville.trim(),
    statut: "PUBLIEE",
    publieeLe: nowIso(),
  };
  offresTable.set(offre.id, offre);
  return { ...offre };
}

export function retirerOffre(offreId: string, partenaireId: string): void {
  const offre = offresTable.get(offreId);
  if (!offre || offre.partenaireId !== partenaireId)
    throw new ErreurMetier("Offre introuvable pour ce partenaire.");
  offre.statut = "RETIREE";
}

/** Used by Réservation: returns only offers that can still be booked. */
export function lireOffre(offreId: string): Offre | null {
  const offre = offresTable.get(offreId);
  return offre && offre.statut === "PUBLIEE" ? { ...offre } : null;
}

export function rechercherOffres(filtre: { ville?: string; voyageurs?: number } = {}): Offre[] {
  return [...offresTable.values()]
    .filter((o) => o.statut === "PUBLIEE")
    .filter((o) => !filtre.ville || o.ville.toLowerCase().includes(filtre.ville.toLowerCase()))
    .filter((o) => !filtre.voyageurs || o.capaciteMax >= filtre.voyageurs)
    .map((o) => ({ ...o }));
}
