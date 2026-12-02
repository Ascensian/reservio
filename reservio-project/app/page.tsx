import Link from "next/link";

const modules = [
  { href: "/catalogue", nom: "Catalogue", role: "Offres de séjour publiées, lues par Réservation" },
  { href: "/reservations", nom: "Réservation", role: "Cœur : lit l'offre, paie via PaiementPort, émet ReservationConfirmee" },
  { href: "/paiements", nom: "Paiement", role: "Implémente PaiementPort, appelle le prestataire de paiement externe" },
  { href: "/partenaires", nom: "Partenaires", role: "Hébergeurs : inscription et publication d'offres au Catalogue" },
  { href: "/notifications", nom: "Notifications", role: "Écoute les événements de Réservation, envoie via la messagerie externe" },
  { href: "/clients", nom: "Clients", role: "Comptes voyageurs" },
];

export default function Home() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Réservio V1</h1>
        <p className="text-zinc-500">Plateforme de réservation de séjours</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {modules.map((m) => (
          <li key={m.href}>
            <Link href={m.href} className="block h-full rounded border border-zinc-200 p-4 hover:border-zinc-400 dark:border-zinc-800">
              <p className="font-semibold">{m.nom}</p>
              <p className="text-sm text-zinc-500">{m.role}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
