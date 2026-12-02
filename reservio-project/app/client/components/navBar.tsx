'use client'

import { useStore } from '@/app/client/components/store'

export type Tab =
  | 'catalogue'
  | 'reservations'
  | 'paiement'
  | 'partenaires'
  | 'espace'
  | 'notifications'

const TABS: { id: Tab; label: string }[] = [
  { id: 'catalogue', label: 'Catalogue' },
  { id: 'reservations', label: 'Réservations' },
  { id: 'paiement', label: 'Paiement' },
  { id: 'partenaires', label: 'Partenaires' },
  { id: 'espace', label: 'Espace partenaire' },
  { id: 'notifications', label: 'Notifications' }
]

export default function NavBar ({
  active,
  onChange
}: {
  active: Tab
  onChange: (tab: Tab) => void
}) {
  const { unreadCount } = useStore()

  return (
    <nav className='mb-8 flex w-full max-w-2xl flex-wrap gap-1 rounded-xl bg-white p-1 shadow-sm'>
      {TABS.map(t => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={`relative flex-1 rounded-lg px-3 py-2 text-sm font-medium transition ${
            active === t.id
              ? 'bg-blue-600 text-white'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          {t.label}
          {t.id === 'notifications' && unreadCount > 0 && (
            <span className='ml-1.5 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] text-white'>
              {unreadCount}
            </span>
          )}
        </button>
      ))}
    </nav>
  )
}
