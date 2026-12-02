// INTERNAL to the Clients module.
import { singleton } from "../shared/kernel";

export interface ClientRecord {
  id: string;
  prenom: string;
  nom: string;
  email: string;
  telephone?: string;
  inscritLe: string;
}

export const clientsTable = singleton("clients.clients", () => new Map<string, ClientRecord>());
