<<<<<<< HEAD
'use client'

import { FormEvent } from 'react'

interface SearchBarProps {
  query: string
  onQueryChange: (value: string) => void
  onOpenCatalog: () => void
}

export default function SearchBar ({
  query,
  onQueryChange,
  onOpenCatalog
}: SearchBarProps) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    onOpenCatalog()
  }

  return (
    <form onSubmit={handleSubmit} className='w-full max-w-2xl'>
      <div className='relative flex items-center'>
        <input
          type='text'
          value={query}
          onFocus={onOpenCatalog}
          onChange={e => {
            onQueryChange(e.target.value)
            onOpenCatalog()
          }}
          placeholder='Rechercher dans le catalogue...'
          className='w-full rounded-lg border border-gray-300 bg-white px-4 py-3 pr-24 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500'
        />
        <button
          type='submit'
          className='absolute right-2 rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-blue-700'
        >
          Rechercher
        </button>
      </div>
    </form>
  )
=======
"use client";

import type { TypeOffre } from "@/modules/catalogue";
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
>>>>>>> pvst
}
