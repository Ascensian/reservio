"use client";

import { useSyncExternalStore } from "react";
import { envoyer, lire } from "@/app/client/lib/api";
import { CLE_AUTH, ecrireAuth, EVENEMENT_AUTH, lireAuth, oublierCache, type Auth, type Session } from "@/app/client/lib/jetons";

export type { Role } from "@/app/client/lib/types";
export type { Session } from "@/app/client/lib/jetons";

const abonnes = new Set<() => void>();
let verifiee = false;

const prevenir = () => abonnes.forEach((a) => a());

function changementAutreOnglet(e: StorageEvent) {
  if (e.key !== CLE_AUTH) return;
  oublierCache();
  prevenir();
}

/** Au premier affichage : le jeton gardé est-il encore valide ? (l'API le rafraîchit au besoin) */
async function verifier() {
  verifiee = true;
  if (!lireAuth()) return;
  try {
    const s = await lire<Session | null>("/auth/session");
    if (!s) ecrireAuth(null);
  } catch (err) {
    console.warn("[session] jeton refusé, déconnexion locale", err);
    if (lireAuth()) ecrireAuth(null);
  }
}

function abonner(abonne: () => void) {
  if (abonnes.size === 0) {
    window.addEventListener("storage", changementAutreOnglet);
    window.addEventListener(EVENEMENT_AUTH, prevenir);
  }
  abonnes.add(abonne);
  if (!verifiee) void verifier();
  return () => {
    abonnes.delete(abonne);
    if (abonnes.size === 0) {
      window.removeEventListener("storage", changementAutreOnglet);
      window.removeEventListener(EVENEMENT_AUTH, prevenir);
    }
  };
}

export function ouvrirSession(auth: Auth) {
  ecrireAuth(auth);
}

export async function fermerSession() {
  const auth = lireAuth();
  ecrireAuth(null);
  if (auth) await envoyer("/auth/deconnexion", { refreshToken: auth.refreshToken }).catch(() => {});
}

const instantane = (): Session | null => lireAuth()?.session ?? null;
const inconnue = () => undefined;

/** undefined pendant le premier rendu (serveur), puis la session ou null. */
export const useSession = (): Session | null | undefined => useSyncExternalStore(abonner, instantane, inconnue);
export const useSessionErreur = (): string | null => null;
