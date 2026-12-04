import * as authRepository from "@/app/client/repositories/authRepository";
import type { Connexion, Inscription } from "@/app/client/models";

export const lireSession = () => authRepository.obtenirSession();
export const connecter = (identifiants: Connexion) => authRepository.connecter(identifiants);
export const inscrire = (details: Inscription) => authRepository.inscrire(details);
export const deconnecter = () => authRepository.deconnecter();
