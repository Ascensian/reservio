// INTERNAL to the Partenaires module.
import { singleton } from "../shared/kernel";

export interface PartenaireRecord {
  id: string;
  raisonSociale: string;
  email: string;
  siret: string;
  inscritLe: string;
}

export const partenairesTable = singleton("partenaires.partenaires", () => new Map<string, PartenaireRecord>());
