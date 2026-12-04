import type { Connexion, Inscription, Session } from "@/app/client/models";
import { envoyer, lire } from "./httpRepository";

export const obtenirSession = () => lire<Session | null>("/session");
export const connecter = (identifiants: Connexion) => envoyer<Session>("/connexion", identifiants);
export const inscrire = (details: Inscription) => envoyer<Session>("/inscription", details);
export const deconnecter = () => envoyer("/deconnexion");
