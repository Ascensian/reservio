'use client'

import { TYPE_LABELS } from '@/app/client/components/dateModal'
import { useStore } from '@/app/client/components/store'

export default function Partenaires () {
  const { items, partners } = useStore()

  return (
    <ul className='grid gap-4 sm:grid-cols-2'>
      {partners.map(p => {
        const offers = items.filter(i => i.partnerId === p.id)
        return (
          <li key={p.id} className='rounded-lg border bg-white p-4 shadow-sm'>
            <p className='font-semibold text-gray-900'>{p.name}</p>
            <p className='mt-1 text-xs text-blue-600'>{p.email}</p>
            <p className='mt-3 text-xs font-medium uppercase text-gray-500'>
              Offres au catalogue
            </p>
            {offers.length === 0 ? (
              <p className='mt-1 text-sm text-gray-500'>Aucune offre.</p>
            ) : (
              <ul className='mt-1 space-y-1 text-sm text-gray-800'>
                {offers.map(o => (
                  <li key={o.id}>
                    {o.title}{' '}
                    <span className='text-gray-500'>
                      · {TYPE_LABELS[o.type]} · {o.city} · {o.price} €
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}
