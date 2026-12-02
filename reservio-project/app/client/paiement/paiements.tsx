'use client'

import { useStore } from '@/app/client/components/store'

export default function Paiements () {
  const { reservations, payments, pay } = useStore()
  const toPay = reservations.filter(r => !r.paid && r.status !== 'annulee')

  return (
    <div className='space-y-8'>
      <section>
        <h2 className='mb-3 text-sm font-semibold text-gray-700'>À payer</h2>
        {toPay.length === 0 ? (
          <p className='text-sm text-gray-500'>Rien à payer.</p>
        ) : (
          <ul className='space-y-3'>
            {toPay.map(r => (
              <li
                key={r.id}
                className='flex items-center justify-between rounded-lg border bg-white p-4 shadow-sm'
              >
                <div>
                  <p className='font-medium text-gray-900'>{r.item.title}</p>
                  <p className='text-xs text-gray-500'>{r.date}</p>
                </div>
                <div className='flex items-center gap-3'>
                  <span className='text-sm font-semibold text-gray-900'>
                    {r.item.price} €
                  </span>
                  <button
                    onClick={() => pay(r.id)}
                    className='rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700'
                  >
                    Payer
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className='mb-3 text-sm font-semibold text-gray-700'>Historique</h2>
        {payments.length === 0 ? (
          <p className='text-sm text-gray-500'>Aucun paiement effectué.</p>
        ) : (
          <ul className='space-y-2'>
            {payments.map(p => {
              const r = reservations.find(x => x.id === p.reservationId)
              return (
                <li
                  key={p.id}
                  className='flex items-center justify-between rounded-lg border bg-white p-3 text-sm'
                >
                  <span className='text-gray-900'>
                    {r?.item.title ?? 'Réservation'}
                    <span className='ml-2 text-xs text-gray-500'>{p.date}</span>
                  </span>
                  <span className='font-medium text-green-700'>
                    {p.amount} € · Payé
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
