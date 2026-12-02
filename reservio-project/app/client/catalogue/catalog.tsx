// 'use client'

import { CatalogItem } from '@/app/client/components/dateModal'

interface CatalogProps {
  searchQuery: string
  onClose: () => void
  onSelectItem: (item: CatalogItem) => void
}

// Exemple de données (à remplacer par vos données API)
const ITEMS: CatalogItem[] = [
  { id: 1, title: 'Salle de réunion A', category: 'Espace' },
  { id: 2, title: 'Studio Photo', category: 'Équipement' },
  { id: 3, title: 'Bureau individuel', category: 'Espace' }
]

export default function Catalog ({
  searchQuery,
  onClose,
  onSelectItem
}: CatalogProps) {
  const filteredItems = ITEMS.filter(item =>
    item.title.toLowerCase().includes(searchQuery.toLowerCase())
  )

  return (
    <div className='mt-4 w-full max-w-2xl rounded-xl border border-gray-200 bg-white p-6 shadow-lg'>
      <div className='mb-4 flex items-center justify-between border-b pb-3'>
        <h2 className='text-lg font-semibold text-gray-800'>
          Catalogue {searchQuery && `— Résultats pour "${searchQuery}"`}
        </h2>
        <button
          onClick={onClose}
          className='text-sm text-gray-500 hover:text-gray-800'
        >
          Fermer ✕
        </button>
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
                <p className='text-xs text-gray-500'>{item.category}</p>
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
}
