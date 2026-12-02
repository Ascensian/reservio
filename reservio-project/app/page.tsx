'use client'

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
import LoginScreen from '@/app/client/components/loginScreen'
import Notifications from '@/app/client/notifications/notifications'

function Screens () {
  const { createReservation, source, loading, currentClient, currentPartner, logout } = useStore()
  const [tab, setTab] = useState<Tab>('catalogue')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null)

  const handleConfirmBooking = (item: CatalogItem, start: string, end: string) => {
    createReservation(item, start, end)
    setSelectedItem(null)
    setTab('reservations')
  }

  return (
    <main className='flex min-h-screen flex-col items-center bg-gray-50 p-8 pt-12'>
      <h1 className='mb-6 text-3xl font-bold tracking-tight text-blue-600'>Reservio</h1>
      {(currentClient || currentPartner) && (
        <p className='mb-4 flex items-center gap-3 text-xs text-gray-600'>
          Connecté : {currentClient?.name ?? currentPartner?.name}
          <button onClick={logout} className='font-medium text-blue-600 hover:underline'>
            Se déconnecter
          </button>
        </p>
      )}
      {currentClient && <NavBar active={tab} onChange={setTab} />}

      {!loading && source === 'demo' && (
        <p className='mb-4 w-full max-w-2xl rounded-lg bg-amber-100 px-3 py-2 text-xs text-amber-800'>
          Mode démo : Supabase n’est pas joignable (schémas non exposés), les
          données affichées sont fictives.
        </p>
      )}

      <div className='w-full max-w-2xl'>
        {!currentClient && !currentPartner && <LoginScreen />}
        {!currentClient && currentPartner && <EspacePartenaire />}
        {currentClient && tab === 'catalogue' && (
          <>
            <SearchBar
              query={searchQuery}
              onQueryChange={setSearchQuery}
              onOpenCatalog={() => {}}
            />
            <Catalog searchQuery={searchQuery} onSelectItem={setSelectedItem} />
          </>
        )}
        {currentClient && tab === 'reservations' && (
          <Reservations onPay={() => setTab('paiement')} />
        )}
        {currentClient && tab === 'paiement' && <Paiements />}
        {currentClient && tab === 'partenaires' && <Partenaires />}
        {currentClient && tab === 'notifications' && <Notifications />}
      </div>

      {currentClient && selectedItem && (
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
}

// export default function Home() {
//   return (
//     <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans dark:bg-black">
//       <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
//         <Image
//           className="dark:invert h-5 w-[100px]"
//           src="/next.svg"
//           alt="Next.js logo"
//           width={100}
//           height={20}
//           priority
//         />
//         <div className="flex flex-col items-center gap-6 text-center sm:items-start sm:text-left">
//           <h1 className="max-w-xs text-3xl font-semibold leading-10 tracking-tight text-black dark:text-zinc-50">
//             To get started, edit the{" "}
//             <code className="rounded bg-black/[.06] px-1.5 py-0.5 font-mono text-[0.9em] dark:bg-white/[.08]">
//               page.tsx
//             </code>{" "}
//             file.
//           </h1>
//           <p className="max-w-md text-lg leading-8 text-zinc-600 dark:text-zinc-400">
//             Looking for a starting point or more instructions? Head over to{" "}
//             <a
//               href="https://vercel.com/templates?framework=next.js&utm_source=create-next-app&utm_medium=appdir-template-tw&utm_campaign=create-next-app"
//               className="font-medium text-zinc-950 dark:text-zinc-50"
//             >
//               Templates
//             </a>{" "}
//             or the{" "}
//             <a
//               href="https://nextjs.org/learn?utm_source=create-next-app&utm_medium=appdir-template-tw&utm_campaign=create-next-app"
//               className="font-medium text-zinc-950 dark:text-zinc-50"
//             >
//               Learning
//             </a>{" "}
//             center.
//           </p>
//         </div>
//         <div className="flex flex-col gap-4 text-base font-medium sm:flex-row">
//           <a
//             className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-background transition-colors hover:bg-[#383838] dark:hover:bg-[#ccc] md:w-[158px]"
//             href="https://vercel.com/new?utm_source=create-next-app&utm_medium=appdir-template-tw&utm_campaign=create-next-app"
//             target="_blank"
//             rel="noopener noreferrer"
//           >
//             <Image
//               className="dark:invert h-[14px] w-4"
//               src="/vercel.svg"
//               alt="Vercel logomark"
//               width={16}
//               height={14}
//             />
//             Deploy Now
//           </a>
//           <a
//             className="flex h-12 w-full items-center justify-center rounded-full border border-solid border-black/[.08] px-5 transition-colors hover:border-transparent hover:bg-black/[.04] dark:border-white/[.145] dark:hover:bg-[#1a1a1a] md:w-[158px]"
//             href="https://nextjs.org/docs?utm_source=create-next-app&utm_medium=appdir-template-tw&utm_campaign=create-next-app"
//             target="_blank"
//             rel="noopener noreferrer"
//           >
//             Documentation
//           </a>
//         </div>
//       </main>
//     </div>
//   );
// }
