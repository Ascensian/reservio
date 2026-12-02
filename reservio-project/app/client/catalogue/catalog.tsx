'use client'

import { CatalogItem, TYPE_LABELS } from '@/app/client/components/dateModal'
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
  const { items, loading } = useStore()
  const q = searchQuery.toLowerCase()
  // La recherche porte sur le titre, la ville et le type
  const filteredItems = items.filter(item =>
    [item.title, item.city, TYPE_LABELS[item.type]]
      .join(' ')
      .toLowerCase()
      .includes(q)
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

      {loading ? (
        <p className='py-4 text-center text-sm text-gray-500'>Chargement…</p>
      ) : filteredItems.length > 0 ? (
        <ul className='space-y-3'>
          {filteredItems.map(item => (
            <li
              key={item.id}
              className='flex items-center justify-between rounded-lg border p-3 hover:bg-gray-50'
            >
              <div>
                <p className='font-medium text-gray-900'>{item.title}</p>
                <p className='text-xs text-gray-500'>
                  {TYPE_LABELS[item.type]} · {item.city} · {item.price} €
                  {item.type === 'HEBERGEMENT' ? ' / nuit' : ' / unité'}
                </p>
              </div>
              <button
                type='button'
                onClick={() => onSelectItem(item)}
                className='rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700'
              >
                Réserver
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
}
