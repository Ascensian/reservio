import { connection } from "next/server";
import { Badge, Section } from "@/app/ui/kit";
import { demarrerApplication } from "@/modules/bootstrap";
import * as notifications from "@/modules/notifications";

/** NOTIFICATIONS screen: messages sent after Réservation's events. */
export default async function Notification() {
  await connection();
  demarrerApplication();
  const liste = notifications.listerNotifications();

  return (
    <Section title="Notifications envoyées" subtitle="Déclenchées par les événements ReservationConfirmee et ReservationAnnulee">
      {liste.length === 0 && <p className="text-sm text-zinc-500">Aucune notification pour l&apos;instant.</p>}
      <ul className="space-y-3">
        {liste.map((n) => (
          <li key={n.id} className="rounded border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge value={n.statut} /><Badge value={n.evenement} />
              <span className="font-medium">{n.sujet}</span>
              <span className="text-zinc-500">→ {n.destinataire}</span>
            </div>
            <pre className="mt-2 whitespace-pre-wrap font-sans text-sm text-zinc-600 dark:text-zinc-400">{n.corps}</pre>
          </li>
        ))}
      </ul>
    </Section>
  );
}
