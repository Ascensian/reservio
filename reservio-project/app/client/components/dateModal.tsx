'use client'

import { useState, FormEvent } from 'react'

export interface CatalogItem {
  id: number
  title: string
  category: string
  price: number
  partnerId: number
}

interface DateModalProps {
  item: CatalogItem
  onClose: () => void
  onConfirm: (item: CatalogItem, date: string) => void
}

export default function DateModal ({
  item,
  onClose,
  onConfirm
}: DateModalProps) {
  const [selectedDate, setSelectedDate] = useState('')

  // Date du jour au format YYYY-MM-DD pour bloquer les dates passées
  const today = new Date().toISOString().split('T')[0]

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!selectedDate) return
    onConfirm(item, selectedDate)
  }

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
          <div>
            <label
              htmlFor='reservation-date'
              className='mb-1 block text-sm font-medium text-gray-700'
            >
              Choisissez une date
            </label>
            <input
              id='reservation-date'
              type='date'
              min={today}
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              required
              className='w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500'
            />
          </div>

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
              disabled={!selectedDate}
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
