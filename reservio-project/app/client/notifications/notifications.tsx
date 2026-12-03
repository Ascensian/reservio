<<<<<<< HEAD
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
            <p className='mt-1 text-xs text-gray-500'>{n.date}</p>
          </li>
        ))}
      </ul>
    </div>
  )
=======
"use client";

import type { Envoi } from "@/modules/notifications";
import { carte, Chargement, ErreurChargement, Reserve, Titre, Vide } from "@/app/client/components/ui";
import { instant } from "@/app/client/lib/format";
import { useRessource } from "@/app/client/lib/useRessource";

const EVENEMENTS: Record<string, string> = {
  ReservationConfirmee: "Confirmation de votre réservation",
  ReservationAnnulee: "Annulation de votre réservation",
};

function Messages({ clientId }: { clientId: string }) {
  const { data, erreur, recharger } = useRessource<Envoi[]>(`/clients/${clientId}/notifications`);
  return (
    <>
      {erreur && <ErreurChargement message={erreur} onReessayer={recharger} />}
      {!data && !erreur && <Chargement />}
      {data?.length === 0 && <Vide titre="Aucun message">Vous en recevrez un à chaque confirmation ou annulation.</Vide>}
      {data && data.length > 0 && (
        <ul className={`${carte} divide-y divide-gray-200`}>
          {data.map((n) => (
            <li key={n.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-4">
              <div>
                <p className="font-medium">{EVENEMENTS[n.evenementSource] ?? n.evenementSource}</p>
                <p className={`text-sm ${n.statutEnvoi === "ECHEC" ? "text-red-500" : "text-gray-600"}`}>
                  {n.statutEnvoi === "ECHEC" ? "L’envoi a échoué" : `Envoyé par ${n.canal === "SMS" ? "SMS" : "email"}`}
                </p>
              </div>
              <time dateTime={n.creeLe} className="text-sm text-gray-600">
                {instant(n.creeLe)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function Notifications() {
  return (
    <div className="mx-auto max-w-3xl">
      <Titre sousTitre="L’historique des messages que nous vous avons envoyés.">Messages</Titre>
      <Reserve role="client">{(s) => <Messages key={s.id} clientId={s.id} />}</Reserve>
    </div>
  );
>>>>>>> pvst
}
