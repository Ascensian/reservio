/**
 * Who is calling the API, and what they may access. Every private route starts with one of the exiger* checks.
 * The ids sent by the browser are never trusted: they are compared with the session.
 */
import * as clients from "@/modules/clients";
import * as partenaires from "@/modules/partenaires";
import * as reservation from "@/modules/reservation";
import { lireAuthUserId } from "@/modules/shared/auth";
import { ErreurMetier } from "@/modules/shared/kernel";
import { introuvable } from "./http";

export interface Session {
  role: "client" | "partenaire";
  id: string;
  nom: string;
  email: string;
}

/** A login belongs to one profile: a client or a partner. */
export async function sessionDe(authUserId: string): Promise<Session | null> {
  const [c, p] = await Promise.all([
    clients.trouverClientParAuth(authUserId),
    partenaires.trouverPartenaireParAuth(authUserId),
  ]);
  if (c) return { role: "client", id: c.id, nom: c.nom, email: c.email };
  if (p) return { role: "partenaire", id: p.id, nom: p.raisonSociale, email: p.emailContact };
  return null;
}

export async function lireSession(): Promise<Session | null> {
  const authUserId = await lireAuthUserId();
  return authUserId ? sessionDe(authUserId) : null;
}

async function exigerRole(role: Session["role"], id?: string): Promise<Session> {
  const s = await lireSession();
  if (!s) throw new ErreurMetier("NON_CONNECTE", "Connectez-vous pour continuer.", 401);
  if (s.role !== role || (id !== undefined && s.id !== id))
    throw new ErreurMetier("ACCES_REFUSE", "Vous n'avez pas accès à cette ressource.", 403);
  return s;
}

/** The caller must be a client and, if `id` is given, that client. */
export const exigerClient = (id?: string) => exigerRole("client", id);

/** The caller must be that partner. */
export const exigerPartenaire = (id: string) => exigerRole("partenaire", id);

/** The caller must be the client who made the booking. Someone else's booking looks like it doesn't exist. */
export async function exigerReservation(id: string): Promise<reservation.Reservation> {
  const s = await exigerClient();
  const r = await reservation.lireReservation(id);
  return r.clientId === s.id ? r : introuvable("RESERVATION_INTROUVABLE", "Réservation introuvable.");
}
