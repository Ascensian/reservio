// INTERNAL to the Catalogue module: no other module may import this file.
import { singleton } from "../shared/kernel";

export type StatutOffre = "PUBLIEE" | "RETIREE";

export interface OffreRecord {
  id: string;
  partenaireId: string;
  titre: string;
  ville: string;
  description: string;
  prixNuitCents: number;
  capaciteMax: number;
  statut: StatutOffre;
  publieeLe: string;
}

export const offresTable = singleton("catalogue.offres", () => new Map<string, OffreRecord>());
