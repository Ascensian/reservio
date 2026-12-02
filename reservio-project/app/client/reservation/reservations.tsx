'use client'

import { useStore, ReservationStatus } from '@/app/client/components/store'

const LABELS: Record<ReservationStatus, { text: string; cls: string }> = {
  en_attente: { text: 'En attente', cls: 'bg-amber-100 text-amber-800' },
  confirmee: { text: 'Confirmée', cls: 'bg-green-100 text-green-800' },
  annulee: { text: 'Annulée', cls: 'bg-gray-200 text-gray-600' }
}

export default function Reservations ({ onPay }: { onPay: () => void }) {
  const { reservations, cancelReservation } = useStore()

  if (reservations.length === 0) {
    return (
      <p className='py-10 text-center text-sm text-gray-500'>
        Aucune réservation pour le moment. Choisissez un élément dans le
        catalogue.
      </p>
    )
  }

  return (
    <ul className='space-y-3'>
      {reservations.map(r => {
        const s = LABELS[r.status]
        return (
          <li
            key={r.id}
            className='flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white p-4 shadow-sm'
          >
            <div>
              <p className='font-medium text-gray-900'>{r.item.title}</p>
              <p className='text-xs text-gray-500'>
                {r.date} · {r.item.price} €
              </p>
            </div>
            <div className='flex items-center gap-2'>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${s.cls}`}>
                {s.text}
              </span>
              {r.status !== 'annulee' && !r.paid && (
                <button
                  onClick={onPay}
                  className='rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700'
                >
                  Payer
                </button>
              )}
              {r.status !== 'annulee' && (
                <button
                  onClick={() => cancelReservation(r.id)}
                  className='rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50'
                >
                  Annuler
                </button>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
