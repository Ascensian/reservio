"use client";

/**
 * Demo session: who is using the app, kept in this browser (localStorage).
 * It is NOT authentication. Everything else comes from the API.
 */
import { useSyncExternalStore } from "react";

export type Role = "client" | "partenaire";

export interface Session {
  role: Role;
  id: string;
  nom: string;
  email: string;
}

const CLE = "reservio.session";
const abonnes = new Set<() => void>();
let brut: string | null = null;
let session: Session | null = null;
let memoire: string | null = null; // used when the browser blocks localStorage

function stockage(): string | null {
  try {
    return localStorage.getItem(CLE);
  } catch {
    return memoire;
  }
}

function instantane(): Session | null {
  const actuel = stockage();
  if (actuel !== brut) {
    brut = actuel;
    try {
      session = actuel ? (JSON.parse(actuel) as Session) : null;
    } catch {
      session = null;
    }
  }
  return session;
}

function abonner(prevenir: () => void) {
  abonnes.add(prevenir);
  window.addEventListener("storage", prevenir); // login/logout in another tab
  return () => {
    abonnes.delete(prevenir);
    window.removeEventListener("storage", prevenir);
  };
}

function enregistrer(valeur: string | null) {
  memoire = valeur;
  try {
    if (valeur) localStorage.setItem(CLE, valeur);
    else localStorage.removeItem(CLE);
  } catch {
    /* memory only */
  }
  abonnes.forEach((prevenir) => prevenir());
}

export const ouvrirSession = (s: Session) =>
  enregistrer(JSON.stringify({ role: s.role, id: s.id, nom: s.nom, email: s.email }));
export const fermerSession = () => enregistrer(null);

const inconnue = () => undefined;

/** undefined = not known yet (server render), null = logged out. */
export const useSession = (): Session | null | undefined =>
  useSyncExternalStore<Session | null | undefined>(abonner, instantane, inconnue);
