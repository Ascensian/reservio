import type { Offre, PartenairePublic } from "@/app/client/models";
import { lire } from "./httpRepository";

export const listerOffres = (signal?: AbortSignal) => lire<Offre[]>("/offres", signal);
export const lireOffre = (id: string, signal?: AbortSignal) => lire<Offre>(`/offres/${id}`, signal);
export const listerPartenaires = (signal?: AbortSignal) =>
  lire<PartenairePublic[]>("/partenaires", signal);
