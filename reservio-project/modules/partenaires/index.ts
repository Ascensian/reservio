/**
 * PARTENAIRES module, public interface.
 * Hosts (hotels, gîtes, owners) sign up and publish their offers to Catalogue.
 */
import * as catalogue from "../catalogue";
import { ErreurMetier, newId, nowIso } from "../shared/kernel";
import { partenairesTable, type PartenaireRecord } from "./internal";

export type Partenaire = Readonly<PartenaireRecord>;

export function inscrirePartenaire(input: { raisonSociale: string; email: string; siret: string }): Partenaire {
  if (!input.raisonSociale.trim()) throw new ErreurMetier("La raison sociale est obligatoire.");
  if (!/^\S+@\S+\.\S+$/.test(input.email)) throw new ErreurMetier("Email partenaire invalide.");
  if (!/^\d{14}$/.test(input.siret)) throw new ErreurMetier("Le SIRET doit contenir 14 chiffres.");
  if ([...partenairesTable.values()].some((p) => p.siret === input.siret))
    throw new ErreurMetier("Un partenaire avec ce SIRET existe déjà.");

  const partenaire: PartenaireRecord = { id: newId("par"), ...input, inscritLe: nowIso() };
  partenairesTable.set(partenaire.id, partenaire);
  return { ...partenaire };
}

export function listerPartenaires(): Partenaire[] {
  return [...partenairesTable.values()].map((p) => ({ ...p }));
}

/** "publie l'offre": checks the partner, then calls Catalogue's interface. */
export function publierOffre(
  partenaireId: string,
  offre: Omit<catalogue.PublicationOffre, "partenaireId">,
): catalogue.Offre {
  if (!partenairesTable.has(partenaireId)) throw new ErreurMetier("Partenaire inconnu.");
  return catalogue.publierOffre({ ...offre, partenaireId });
}
