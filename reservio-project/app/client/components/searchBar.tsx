"use client";

import { useSyncExternalStore } from "react";
import type { TypeOffre } from "@/modules/catalogue";
import { ajouterJours, jourParis } from "@/app/client/lib/format";
import { Champ, champ, Choix } from "./ui";

export interface Filtres {
  q: string;
  type: TypeOffre | "TOUT";
  dateDebut: string;
  dateFin: string;
  prixMax: string;
}

export const AUCUN_FILTRE: Filtres = { q: "", type: "TOUT", dateDebut: "", dateFin: "", prixMax: "" };

/** Same limit as the API. */
const NUITS_MAX = 30;

const sansAbonnement = () => () => {};

export default function SearchBar({ filtres, onChange }: { filtres: Filtres; onChange: (f: Filtres) => void }) {
  // Only known in the browser: this page is prerendered at build time.
  const aujourdhui = useSyncExternalStore(sansAbonnement, () => jourParis(), () => "");
  const premierJour = filtres.dateDebut || aujourdhui;
  const changer = (f: Partial<Filtres>) => onChange({ ...filtres, ...f });

  function changerDebut(dateDebut: string) {
    const { dateFin } = filtres;
    const garder = dateDebut && dateFin > dateDebut && dateFin <= ajouterJours(dateDebut, NUITS_MAX);
    changer({ dateDebut, dateFin: garder ? dateFin : "" });
  }

  return (
    <search className="mb-6 block space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={filtres.q}
          onChange={(e) => changer({ q: e.target.value })}
          aria-label="Rechercher une ville ou une offre"
          placeholder="Ville ou nom de l’offre"
          className={`${champ} sm:max-w-sm`}
        />
        <Choix<Filtres["type"]>
          label="Type d’offre"
          valeur={filtres.type}
          options={[
            { valeur: "TOUT", texte: "Tout" },
            { valeur: "HEBERGEMENT", texte: "Séjours" },
            { valeur: "ACTIVITE", texte: "Activités" },
          ]}
          onChange={(type) => changer({ type })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:max-w-xl sm:grid-cols-3">
        <Champ label="Arrivée">
          <input type="date" min={aujourdhui || undefined} value={filtres.dateDebut} onChange={(e) => changerDebut(e.target.value)} className={champ} />
        </Champ>
        <Champ label="Départ">
          <input
            type="date"
            disabled={!filtres.dateDebut}
            min={premierJour ? ajouterJours(premierJour, 1) : undefined}
            max={filtres.dateDebut ? ajouterJours(filtres.dateDebut, NUITS_MAX) : undefined}
            value={filtres.dateFin}
            onChange={(e) => changer({ dateFin: e.target.value })}
            className={champ}
          />
        </Champ>
        <Champ label="Prix maximum (€)">
          <input
            type="number"
            inputMode="decimal"
            min="0"
            value={filtres.prixMax}
            onChange={(e) => changer({ prixMax: e.target.value })}
            className={champ}
          />
        </Champ>
      </div>
    </search>
  );
}
