'use client'

import { useStore } from '@/app/client/components/store'

export default function Notifications () {
  const { notifications, markRead, markAllRead, unreadCount } = useStore()

  if (notifications.length === 0) {
    return (
      <p className='py-10 text-center text-sm text-gray-500'>
        Aucune notification.
      </p>
    )
  }

  return (
    <div>
      <div className='mb-3 flex justify-end'>
        <button
          onClick={markAllRead}
          disabled={unreadCount === 0}
          className='text-xs font-medium text-blue-600 hover:underline disabled:text-gray-400 disabled:no-underline'
        >
          Tout marquer comme lu
        </button>
      </div>
      <ul className='space-y-2'>
        {notifications.map(n => (
          <li
            key={n.id}
            onClick={() => markRead(n.id)}
            className={`cursor-pointer rounded-lg border p-3 text-sm ${
              n.read
                ? 'bg-white text-gray-600'
                : 'border-blue-200 bg-blue-50 text-gray-900'
            }`}
          >
            <p>{n.message}</p>
            <p className='mt-1 text-xs text-gray-500'>
              {n.date} · {n.canal} · {n.evenement} · {n.statut}
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
