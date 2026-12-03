<<<<<<< HEAD
'use client'

import { CatalogItem } from '@/app/client/components/dateModal'
import { useStore } from '@/app/client/components/store'

interface CatalogProps {
  searchQuery: string
  onClose?: () => void
  onSelectItem: (item: CatalogItem) => void
}


export default function Catalog ({
  searchQuery,
  onClose,
  onSelectItem
}: CatalogProps) {
  const { items } = useStore()
  const filteredItems = items.filter(item =>
    item.title.toLowerCase().includes(searchQuery.toLowerCase())
  )

  return (
    <div className='mt-4 w-full max-w-2xl rounded-xl border border-gray-200 bg-white p-6 shadow-lg'>
      <div className='mb-4 flex items-center justify-between border-b pb-3'>
        <h2 className='text-lg font-semibold text-gray-800'>
          Catalogue {searchQuery && `— Résultats pour "${searchQuery}"`}
        </h2>
        {onClose && (
          <button
            onClick={onClose}
            className='text-sm text-gray-500 hover:text-gray-800'
          >
            Fermer ✕
          </button>
        )}
      </div>

      {filteredItems.length > 0 ? (
        <ul className='space-y-3'>
          {filteredItems.map(item => (
            <li
              key={item.id}
              className='flex items-center justify-between rounded-lg border p-3 hover:bg-gray-50'
            >
              <div>
                <p className='font-medium text-gray-900'>{item.title}</p>
                <p className='text-xs text-gray-500'>
                  {item.category} · {item.price} €
                </p>
              </div>
              <button
                type='button'
                onClick={() => onSelectItem(item)}
                className='rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700'
              >
                Sélectionner
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className='py-4 text-center text-sm text-gray-500'>
          Aucun élément trouvé.
        </p>
      )}
    </div>
  )
=======
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Offre, TypeOffre } from "@/modules/catalogue";
import DateModal from "@/app/client/components/dateModal";
import SearchBar, { type FiltreType } from "@/app/client/components/searchBar";
import { useSession } from "@/app/client/components/store";
import { btnPrimaire, carte, ErreurChargement, Titre, Vide } from "@/app/client/components/ui";
import { euros, pluriel } from "@/app/client/lib/format";
import { useRessource } from "@/app/client/lib/useRessource";

/** Lower case without accents: "Évian" matches "evian". */
const normaliser = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** The schema has no photos: each type of offer gets its own drawing. */
function Illustration({ type }: { type: TypeOffre }) {
  return (
    <svg viewBox="0 0 320 130" preserveAspectRatio="xMidYMax slice" className="h-32 w-full" aria-hidden="true">
      {type === "HEBERGEMENT" ? (
        <>
          <rect width="320" height="130" className="fill-green-100" />
          <circle cx="252" cy="36" r="15" className="fill-amber-100" />
          <path d="M0 98 70 42l48 38 52-52 70 60 40-26 40 32v36H0Z" className="fill-blue-200" />
          <path d="M0 112q80-22 160-6t160-8v32H0Z" className="fill-blue-500" />
          <path d="M122 72v40h66V72" className="fill-white" />
          <path d="m114 76 41-32 41 32Z" className="fill-gray-700" />
          <path d="M147 88h16v24h-16Z" className="fill-blue-700" />
        </>
      ) : (
        <>
          <rect width="320" height="130" className="fill-amber-100" />
          <circle cx="70" cy="44" r="18" className="fill-white" />
          <path d="M190 70q50-40 130-26v40H190Z" className="fill-blue-200" />
          <path d="M0 78q40-10 80 0t80 0 80 0 80 0v52H0Z" className="fill-blue-500" />
          <path d="M96 82q64 24 128 0-20 24-64 24T96 82Z" className="fill-red-500" />
          <path d="m132 102 58-46" className="stroke-gray-800" strokeWidth="4" strokeLinecap="round" />
          <path d="M0 108q40-10 80 0t80 0 80 0 80 0v22H0Z" className="fill-blue-600" />
        </>
      )}
    </svg>
  );
}

export default function Catalog() {
  const router = useRouter();
  const session = useSession();
  const { data: offres, erreur, recharger } = useRessource<Offre[]>("/offres");
  const [recherche, setRecherche] = useState("");
  const [type, setType] = useState<FiltreType>("TOUT");
  const [choisie, setChoisie] = useState<Offre | null>(null);

  const q = normaliser(recherche.trim());
  const visibles = offres?.filter(
    (o) => (type === "TOUT" || o.type === type) && normaliser(`${o.titre} ${o.ville}`).includes(q),
  );

  return (
    <>
      <Titre sousTitre="Séjours et activités, proposés par nos partenaires.">Où partez-vous ?</Titre>
      <SearchBar recherche={recherche} type={type} onRecherche={setRecherche} onType={setType} />
      {erreur && <ErreurChargement message={erreur} onReessayer={recharger} />}

      <p role="status" className="mb-3 text-sm text-gray-600">
        {visibles ? pluriel(visibles.length, "offre") : erreur ? "" : "Chargement des offres…"}
      </p>

      {!visibles && !erreur && (
        <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-xl bg-gray-100" />
          ))}
        </div>
      )}

      {visibles?.length === 0 &&
        (offres?.length === 0 ? (
          <Vide titre="Aucune offre pour le moment" />
        ) : (
          <Vide titre="Aucune offre ne correspond">Essayez une autre ville ou un autre type d’offre.</Vide>
        ))}

      {visibles && visibles.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibles.map((o) => (
            <li key={o.id} className={`${carte} flex flex-col overflow-hidden`}>
              <Illustration type={o.type} />
              <div className="flex flex-1 flex-col p-4">
                <p className="text-sm text-gray-600">
                  {o.type === "HEBERGEMENT" ? "Séjour" : "Activité"} à {o.ville}
                </p>
                <h2 className="mt-0.5 font-semibold break-words text-gray-900">{o.titre}</h2>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                  <p>
                    <strong className="text-lg tabular-nums">{euros(o.prix)}</strong>
                    {o.type === "HEBERGEMENT" && <span className="text-sm text-gray-600"> / nuit</span>}
                  </p>
                  {session?.role === "client" && (
                    <button type="button" onClick={() => setChoisie(o)} aria-label={`Réserver ${o.titre}`} className={btnPrimaire}>
                      Réserver
                    </button>
                  )}
                  {session === null && (
                    <Link href="/connexion" aria-label={`Se connecter pour réserver ${o.titre}`} className={btnPrimaire}>
                      Réserver
                    </Link>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {choisie && session?.role === "client" && (
        <DateModal
          offre={choisie}
          clientId={session.id}
          onFermer={() => setChoisie(null)}
          onReserve={() => {
            setChoisie(null);
            router.push("/reservations");
          }}
        />
      )}
    </>
  );
>>>>>>> pvst
}
