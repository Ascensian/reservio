"use client";

import * as catalogueService from "@/app/client/services/catalogueService";
import { useResourceController } from "./useResourceController";

const chargerPartenaires = (_cle: string, signal: AbortSignal) =>
  catalogueService.listerPartenaires(signal);
const chargerOffres = (_cle: string, signal: AbortSignal) => catalogueService.listerOffres(signal);

export function usePartenairesController() {
  const partenaires = useResourceController("partenaires", chargerPartenaires);
  const offres = useResourceController("offres", chargerOffres);
  const erreur = partenaires.erreur ?? offres.erreur;
  const recharger = () => {
    partenaires.recharger();
    offres.recharger();
  };

  return { partenaires, offres, erreur, recharger };
}
