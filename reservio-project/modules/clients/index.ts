/**
 * CLIENTS module, public interface.
 * Manages traveller accounts. No other module calls it in the logical view:
 * the application layer reads a client's contact details and passes them to Réservation.
 */
import { ErreurMetier, newId, nowIso } from "../shared/kernel";
import { clientsTable, type ClientRecord } from "./internal";

export type Client = Readonly<ClientRecord>;

export function inscrireClient(input: { prenom: string; nom: string; email: string; telephone?: string }): Client {
  if (!input.prenom.trim() || !input.nom.trim()) throw new ErreurMetier("Prénom et nom sont obligatoires.");
  const email = input.email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new ErreurMetier("Email client invalide.");
  if ([...clientsTable.values()].some((c) => c.email === email))
    throw new ErreurMetier("Un compte existe déjà avec cet email.");

  const client: ClientRecord = { id: newId("cli"), ...input, email, inscritLe: nowIso() };
  clientsTable.set(client.id, client);
  return { ...client };
}

export function lireClient(clientId: string): Client | null {
  const c = clientsTable.get(clientId);
  return c ? { ...c } : null;
}

export function listerClients(): Client[] {
  return [...clientsTable.values()].map((c) => ({ ...c }));
}
