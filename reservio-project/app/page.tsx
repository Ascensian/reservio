'use client'

import { useState } from 'react'
import SearchBar from '@/app/client/components/searchBar'
import Catalog from '@/app/client/catalogue/catalog'
import DateModal, { CatalogItem } from '@/app/client/components/dateModal'

export default function Home () {
  const [searchQuery, setSearchQuery] = useState('')
  const [isCatalogOpen, setIsCatalogOpen] = useState(false)
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null)

  const handleConfirmBooking = (item: CatalogItem, date: string) => {
    // Ici, vous pourrez appeler votre API backend (ex: fetch('/api/reservations', ...))
    alert(`Réservation envoyée pour "${item.title}" le ${date} !`)
    setSelectedItem(null) // Ferme la popup
    setIsCatalogOpen(false) // Ferme le catalogue (optionnel)
  }

  return (
    <main className='flex min-h-screen flex-col items-center bg-gray-50 p-8 pt-20'>
      <SearchBar
        query={searchQuery}
        onQueryChange={setSearchQuery}
        onOpenCatalog={() => setIsCatalogOpen(true)}
      />

      {isCatalogOpen && (
        <Catalog
          searchQuery={searchQuery}
          onClose={() => setIsCatalogOpen(false)}
          onSelectItem={item => setSelectedItem(item)}
        />
      )}

      {selectedItem && (
        <DateModal
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          onConfirm={handleConfirmBooking}
        />
      )}
    </main>
  )
}
