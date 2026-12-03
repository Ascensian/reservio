"use client";

import type { Envoi } from "@/modules/notifications";
import { carte, Chargement, ErreurChargement, Reserve, Titre, Vide } from "@/app/client/components/ui";
import { instant } from "@/app/server/lib/format";
import { useRessource } from "@/app/server/lib/useRessource";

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
}
