import type { DomainEvent } from "../shared/event-bus";

export type TypeOffre = "HEBERGEMENT" | "ACTIVITE";

/** Published by Partenaires when an offer is created, changed or withdrawn. Always carries the whole offer. */
export interface OffreEvenement extends DomainEvent {
  type: "OffrePubliee" | "OffreRetiree";
  offreId: string;
  partenaireId: string;
  typeOffre: TypeOffre;
  titre: string;
  ville: string;
  prix: number;
  actif: boolean;
  misAJourLe: string;
}
