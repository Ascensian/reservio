"use client";

import { useSyncExternalStore } from "react";
import { envoyer, lire } from "@/app/client/lib/api";

export type Role = "client" | "partenaire";

export interface Session {
  role: Role;
  id: string;
  nom: string;
  email: string;
}

const CLE = "reservio.session.changed";
const abonnes = new Set<() => void>();
let session: Session | null | undefined;
let erreur: string | null = null;
let chargement = false;
let version = 0;

function prevenir() {
  abonnes.forEach((abonne) => abonne());
}

async function actualiser() {
  const actuelle = ++version;
  chargement = true;
  try {
    const resultat = await lire<Session | null>("/session");
    if (actuelle !== version) return;
    session = resultat;
    erreur = null;
  } catch (err) {
    if (actuelle !== version) return;
    console.error("[session] Impossible de vérifier la session", err);
    session = null;
    erreur = "Impossible de vérifier la session. Actualisez la page.";
  } finally {
    if (actuelle === version) {
      chargement = false;
      prevenir();
    }
  }
}

function changementExterne(e: StorageEvent) {
  if (e.key === CLE) void actualiser();
}

function abonner(abonne: () => void) {
  if (abonnes.size === 0) window.addEventListener("storage", changementExterne);
  abonnes.add(abonne);
  if (session === undefined && !chargement) void actualiser();
  return () => {
    abonnes.delete(abonne);
    if (abonnes.size === 0) window.removeEventListener("storage", changementExterne);
  };
}

function notifierAutresOnglets() {
  try {
    localStorage.setItem(CLE, crypto.randomUUID());
  } catch (err) {
    console.error("[session] Synchronisation entre onglets indisponible", err);
  }
}

export function ouvrirSession(valeur: Session) {
  version++;
  chargement = false;
  session = valeur;
  erreur = null;
  prevenir();
  notifierAutresOnglets();
}

export async function fermerSession() {
  await envoyer("/deconnexion");
  version++;
  chargement = false;
  session = null;
  erreur = null;
  prevenir();
  notifierAutresOnglets();
}

const inconnue = () => undefined;
export const useSession = (): Session | null | undefined =>
  useSyncExternalStore(abonner, () => session, inconnue);
export const useSessionErreur = (): string | null =>
  useSyncExternalStore(abonner, () => erreur, () => null);
