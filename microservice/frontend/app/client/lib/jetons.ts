/**
 * Jetons Keycloak de l'utilisateur connecté (V2).
 * Gardés dans le localStorage pour rester connecté d'un onglet à l'autre ; le front les envoie
 * à l'API Gateway dans l'en-tête Authorization: Bearer <jeton>.
 */
import type { Role } from "./types";

export interface Session {
  role: Role;
  roles: Role[];
  id: string;
  nom: string;
  email: string;
}

export interface Auth {
  accessToken: string;
  refreshToken: string;
  session: Session;
}

export const CLE_AUTH = "reservio.auth";
export const EVENEMENT_AUTH = "reservio:auth";

let cache: Auth | null | undefined;

export function lireAuth(): Auth | null {
  if (typeof window === "undefined") return null;
  if (cache === undefined) {
    try {
      cache = JSON.parse(localStorage.getItem(CLE_AUTH) ?? "null") as Auth | null;
    } catch {
      cache = null;
    }
  }
  return cache;
}

export function ecrireAuth(a: Auth | null) {
  cache = a;
  try {
    if (a) localStorage.setItem(CLE_AUTH, JSON.stringify(a));
    else localStorage.removeItem(CLE_AUTH);
  } catch (err) {
    console.error("[auth] stockage indisponible", err);
  }
  window.dispatchEvent(new Event(EVENEMENT_AUTH));
}

/** Un autre onglet a changé la session : relire le stockage. */
export function oublierCache() {
  cache = undefined;
}
