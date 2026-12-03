/**
 * CLIENTS module, public interface.
 * Traveller accounts. R7: tracks the last stay for the 3-year GDPR purge.
 */
import type { ReservationAnnulee, ReservationConfirmee } from "../reservation";
import { eventBus } from "../shared/event-bus";
import { ErreurMetier, exigerUuid } from "../shared/kernel";
import { utilisateursRepo, type UtilisateurRow } from "./internal";

export interface Client {
  id: string;
  email: string;
  nom: string;
  telephone: string | null;
  dernierSejourLe: string | null;
  creeLe: string;
}

const versClient = (r: UtilisateurRow): Client => ({
  id: r.id,
  email: r.email,
  nom: r.nom,
  telephone: r.telephone,
  dernierSejourLe: r.dernier_sejour_le,
  creeLe: r.cree_le,
});

export async function inscrireClient(input: { email: string; nom: string; telephone?: string; authUserId?: string }): Promise<Client> {
  const email = input.email?.trim().toLowerCase();
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new ErreurMetier("PARAMETRE_INVALIDE", "Email invalide.");
  if (!input.nom?.trim()) throw new ErreurMetier("PARAMETRE_INVALIDE", "Le nom est obligatoire.");
  return versClient(
    await utilisateursRepo.inserer({ email, nom: input.nom.trim(), telephone: input.telephone?.trim() || null,
      ...(input.authUserId ? { id: exigerUuid(input.authUserId, "authUserId"), auth_user_id: input.authUserId } : {}) }),
  );
}

export async function lireClient(clientId: string): Promise<Client | null> {
  const r = await utilisateursRepo.parId(exigerUuid(clientId, "clientId"));
  return r ? versClient(r) : null;
}

/** Demo login (V1 has no authentication). Emails are stored in lower case. */
export async function trouverClientParEmail(email: string): Promise<Client | null> {
  const r = await utilisateursRepo.parEmail(email.trim().toLowerCase());
  return r ? versClient(r) : null;
}

/** R7: anonymises clients inactive for 3 years. Returns the number of clients purged. */
export const purgerClientsInactifs = () => utilisateursRepo.purger();

/** Subscribes Clients to the events it needs (R7: date of the last stay). */
export function demarrerClients() {
  eventBus.subscribe<ReservationConfirmee>("ReservationConfirmee", (e) =>
    utilisateursRepo.enregistrerSejour(e.clientId, e.dateFin),
  );
  // A cancelled booking is not a stay: go back to the latest one still confirmed.
  eventBus.subscribe<ReservationAnnulee>("ReservationAnnulee", (e) =>
    utilisateursRepo.definirDernierSejour(e.clientId, e.dernierSejourClient),
  );
}
