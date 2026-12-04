"use client";

import { useState } from "react";
import type { Offre, TypeOffre } from "@/app/client/models";
import * as catalogueService from "@/app/client/services/catalogueService";
import { useResourceController } from "./useResourceController";

const chargerOffres = (_cle: string, signal: AbortSignal) => catalogueService.listerOffres(signal);

export function useCatalogueController() {
  const resource = useResourceController<Offre[]>("offres", chargerOffres);
  const [recherche, setRecherche] = useState("");
  const [type, setType] = useState<TypeOffre | "TOUT">("TOUT");
  const [choisie, setChoisie] = useState<Offre | null>(null);
  const visibles = resource.data
    ? catalogueService.filtrerOffres(resource.data, recherche, type)
    : undefined;

  return { ...resource, recherche, setRecherche, type, setType, choisie, setChoisie, visibles };
}
