<<<<<<< HEAD
'use client'

import { createClient } from '@/app/utils/supabase/server'
import { cookies } from 'next/headers'
import { useState } from 'react'
import SearchBar from '@/app/client/components/searchBar'
import NavBar, { Tab } from '@/app/client/components/navBar'
import { StoreProvider, useStore } from '@/app/client/components/store'
import Catalog from '@/app/client/catalogue/catalog'
import DateModal, { CatalogItem } from '@/app/client/components/dateModal'
import Reservations from '@/app/client/reservation/reservations'
import Paiements from '@/app/client/paiement/paiements'
import Partenaires from '@/app/client/partenaire/partenaires'
import EspacePartenaire from '@/app/client/partenaire/main'
import Notifications from '@/app/client/notifications/notifications'
export const instant = false




async function Screens ()  {
  const { createReservation } = useStore()
  const [tab, setTab] = useState<Tab>('catalogue')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null)

  const handleConfirmBooking = (item: CatalogItem, date: string) => {
    createReservation(item, date)
    setSelectedItem(null)
    setTab('reservations')
  }

    const cookieStore = await cookies()
  const supabase = createClient(cookieStore)

  const { data: todos } = await supabase.from('todos').select()

  return (
    <main className='flex min-h-screen flex-col items-center bg-gray-50 p-8 pt-12'>
      <h1 className='mb-6 text-3xl font-bold tracking-tight text-blue-600'>Reservio</h1>
      <NavBar active={tab} onChange={setTab} />

      <div className='w-full max-w-2xl'>
        {tab === 'catalogue' && (
          <>
            <SearchBar
              query={searchQuery}
              onQueryChange={setSearchQuery}
              onOpenCatalog={() => {}}
            />
            <Catalog searchQuery={searchQuery} onSelectItem={setSelectedItem} />
          </>
        )}
        {tab === 'reservations' && (
          <Reservations onPay={() => setTab('paiement')} />
        )}
        {tab === 'paiement' && <Paiements />}
        {tab === 'partenaires' && <Partenaires />}
        {tab === 'espace' && <EspacePartenaire />}
        {tab === 'notifications' && <Notifications />}
      </div>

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

export default function Home () {
  return (
    <StoreProvider>
      <Screens />
    </StoreProvider>
  )
=======
import Catalog from "@/app/client/catalogue/catalog";

export default function Page() {
  return <Catalog />;
>>>>>>> pvst
}
