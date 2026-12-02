'use client'

import { useState, FormEvent } from 'react'

export type OfferType = 'HEBERGEMENT' | 'ACTIVITE'

export interface CatalogItem {
  id: string
  title: string
  type: OfferType
  city: string
  price: number
  partnerId: string
}

export const TYPE_LABELS: Record<OfferType, string> = {
  HEBERGEMENT: 'Hébergement',
  ACTIVITE: 'Activité'
}

interface DateModalProps {
  item: CatalogItem
  onClose: () => void
  onConfirm: (item: CatalogItem, start: string, end: string) => void
}

const DAY = 24 * 3600 * 1000

export function nightsBetween (start: string, end: string) {
  return Math.round((Date.parse(end) - Date.parse(start)) / DAY)
}

export default function DateModal ({
  item,
  onClose,
  onConfirm
}: DateModalProps) {
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')

  // Date du jour au format YYYY-MM-DD pour bloquer les dates passées
  const today = new Date().toISOString().split('T')[0]
  const nights = start && end ? nightsBetween(start, end) : 0
  const valid = nights > 0

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!valid) return
    onConfirm(item, start, end)
  }

  const inputCls =
    'w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500'

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4'>
      <div className='w-full max-w-md rounded-xl bg-white p-6 shadow-xl'>
        <div className='mb-4 flex items-center justify-between border-b pb-3'>
          <h3 className='text-lg font-semibold text-gray-900'>
            Réserver : {item.title}
          </h3>
          <button
            onClick={onClose}
            className='text-gray-400 hover:text-gray-700'
            aria-label='Fermer'
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className='space-y-4'>
          <div className='grid grid-cols-2 gap-4'>
            <div>
              <label
                htmlFor='reservation-start'
                className='mb-1 block text-sm font-medium text-gray-700'
              >
                Arrivée
              </label>
              <input
                id='reservation-start'
                type='date'
                min={today}
                value={start}
                onChange={e => setStart(e.target.value)}
                required
                className={inputCls}
              />
            </div>
            <div>
              <label
                htmlFor='reservation-end'
                className='mb-1 block text-sm font-medium text-gray-700'
              >
                Départ
              </label>
              <input
                id='reservation-end'
                type='date'
                min={start || today}
                value={end}
                onChange={e => setEnd(e.target.value)}
                required
                className={inputCls}
              />
            </div>
          </div>

          <p className='text-sm text-gray-600'>
            {valid
              ? `${nights} ${item.type === 'HEBERGEMENT' ? 'nuit(s)' : 'jour(s)'} × ${item.price} € = ${nights * item.price} €`
              : 'Le départ doit être après l’arrivée.'}
          </p>
          <p className='text-xs text-gray-500'>
            Sans paiement sous 15 minutes, la réservation expire.
          </p>

          <div className='flex justify-end gap-3 pt-2'>
            <button
              type='button'
              onClick={onClose}
              className='rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50'
            >
              Annuler
            </button>
            <button
              type='submit'
              disabled={!valid}
              className='rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300'
            >
              Envoyer
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

