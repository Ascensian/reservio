'use client'

import { useEffect, useState } from 'react'
import {
  effectiveStatus,
  penaltyFor,
  ReservationStatus,
  useStore
} from '@/app/client/components/store'

const LABELS: Record<ReservationStatus, { text: string; cls: string }> = {
  EN_ATTENTE: { text: 'En attente de paiement', cls: 'bg-amber-100 text-amber-800' },
  CONFIRMEE: { text: 'Confirmée', cls: 'bg-green-100 text-green-800' },
  EXPIREE: { text: 'Expirée', cls: 'bg-gray-200 text-gray-600' },
  ANNULEE: { text: 'Annulée', cls: 'bg-gray-200 text-gray-600' }
}

function remaining (ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export default function Reservations ({ onPay }: { onPay: () => void }) {
  const { reservations, cancelReservation } = useStore()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  if (reservations.length === 0) {
    return (
      <p className='py-10 text-center text-sm text-gray-500'>
        Aucune réservation pour le moment. Choisissez une offre dans le
        catalogue.
      </p>
    )
  }

  return (
    <ul className='space-y-3'>
      {reservations.map(r => {
        const status = effectiveStatus(r, now)
        const s = LABELS[status]
        const active = status === 'EN_ATTENTE' || status === 'CONFIRMEE'
        const penalty = penaltyFor(r, now)
        return (
          <li
            key={r.id}
            className='flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white p-4 shadow-sm'
          >
            <div>
              <p className='font-medium text-gray-900'>{r.item.title}</p>
              <p className='text-xs text-gray-500'>
                {r.item.city} · du {r.start} au {r.end} · {r.total} €
              </p>
              {status === 'EN_ATTENTE' && (
                <p className='mt-1 text-xs text-amber-800'>
                  Expire dans {remaining(r.expiresAt - now)}
                </p>
              )}
              {status === 'ANNULEE' && r.penalty > 0 && (
                <p className='mt-1 text-xs text-red-500'>
                  Pénalité d’annulation : {r.penalty} €
                </p>
              )}
            </div>
            <div className='flex items-center gap-2'>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${s.cls}`}>
                {s.text}
              </span>
              {status === 'EN_ATTENTE' && (
                <button
                  onClick={onPay}
                  className='rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700'
                >
                  Payer
                </button>
              )}
              {active && (
                <button
                  onClick={() => {
                    const msg = penalty
                      ? `Annuler avec une pénalité de ${penalty} € (séjour dans moins de 48 h) ?`
                      : 'Annuler cette réservation sans frais ?'
                    if (!window.confirm(msg)) return
                    cancelReservation(r.id).then(err => {
                      if (err) window.alert(err)
                    })
                  }}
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
