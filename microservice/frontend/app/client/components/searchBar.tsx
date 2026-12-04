"use client";

import type { TypeOffre } from "@/app/client/lib/types";
import { champ, Choix } from "./ui";

export type FiltreType = TypeOffre | "TOUT";

export default function SearchBar({
  recherche,
  type,
  onRecherche,
  onType,
}: {
  recherche: string;
  type: FiltreType;
  onRecherche: (v: string) => void;
  onType: (v: FiltreType) => void;
}) {
  return (
    <search className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
      <input
        type="search"
        value={recherche}
        onChange={(e) => onRecherche(e.target.value)}
        aria-label="Rechercher une ville ou une offre"
        placeholder="Ville ou nom de l’offre"
        className={`${champ} sm:max-w-sm`}
      />
      <Choix<FiltreType>
        label="Type d’offre"
        valeur={type}
        options={[
          { valeur: "TOUT", texte: "Tout" },
          { valeur: "HEBERGEMENT", texte: "Séjours" },
          { valeur: "ACTIVITE", texte: "Activités" },
        ]}
        onChange={onType}
      />
    </search>
  );
}
