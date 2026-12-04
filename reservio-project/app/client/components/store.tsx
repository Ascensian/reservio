"use client";

/**
 * Who is logged in. The session itself is in httpOnly cookies that this code can't read:
 * the API says who they belong to (GET /api/connexion). This is for display only, the API checks every request.
 */
import { useSyncExternalStore } from "react";
import { envoyer, lire, quandDeconnecte, supprimer } from "@/app/client/lib/api";

export type Role = "client" | "partenaire";

export interface Session {
  role: Role;
  id: string;
  nom: string;
  email: string;
}

const abonnes = new Set<() => void>();
let session: Session | null | undefined;
let version = 0;

function definir(s: Session | null) {
  version++; // an older answer still on its way is ignored
  session = s;
  abonnes.forEach((prevenir) => prevenir());
}

async function actualiser() {
  const v = ++version;
  try {
    const s = await lire<Session | null>("/connexion");
    if (v === version) definir(s);
  } catch {
    // Network or server problem: keep what we know. On the first load, show the visitor's view.
    if (v === version && session === undefined) definir(null);
  }
}

// Login or logout in another tab, or a session that ended in the meantime.
const auRetour = () => {
  if (document.visibilityState === "visible") void actualiser();
};

function abonner(prevenir: () => void) {
  if (abonnes.size === 0) {
    document.addEventListener("visibilitychange", auRetour);
    if (session === undefined) void actualiser();
  }
  abonnes.add(prevenir);
  return () => {
    abonnes.delete(prevenir);
    if (abonnes.size === 0) document.removeEventListener("visibilitychange", auRetour);
  };
}

quandDeconnecte(() => definir(null));

export async function seConnecter(email: string, motDePasse: string): Promise<Session> {
  const s = await envoyer<Session>("/connexion", { email, motDePasse });
  definir(s);
  return s;
}

export async function seDeconnecter() {
  await supprimer<null>("/connexion");
  definir(null);
}

const instantane = () => session;
const inconnue = () => undefined;

/** undefined = not known yet, null = logged out. */
export const useSession = (): Session | null | undefined =>
  useSyncExternalStore<Session | null | undefined>(abonner, instantane, inconnue);
