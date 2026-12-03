<<<<<<< HEAD
'use client'

import { useStore } from '@/app/client/components/store'

export type Tab =
  | 'catalogue'
  | 'reservations'
  | 'paiement'
  | 'partenaires'
  | 'espace'
  | 'notifications'

const TABS: { id: Tab; label: string }[] = [
  { id: 'catalogue', label: 'Catalogue' },
  { id: 'reservations', label: 'Réservations' },
  { id: 'paiement', label: 'Paiement' },
  { id: 'partenaires', label: 'Partenaires' },
  { id: 'espace', label: 'Espace partenaire' },
  { id: 'notifications', label: 'Notifications' }
]

export default function NavBar ({
  active,
  onChange
}: {
  active: Tab
  onChange: (tab: Tab) => void
}) {
  const { unreadCount } = useStore()

  return (
    <nav className='mb-8 flex w-full max-w-2xl flex-wrap gap-1 rounded-xl bg-white p-1 shadow-sm'>
      {TABS.map(t => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={`relative flex-1 rounded-lg px-3 py-2 text-sm font-medium transition ${
            active === t.id
              ? 'bg-blue-600 text-white'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          {t.label}
          {t.id === 'notifications' && unreadCount > 0 && (
            <span className='ml-1.5 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] text-white'>
              {unreadCount}
            </span>
          )}
        </button>
      ))}
    </nav>
  )
=======
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { fermerSession, useSession, type Role } from "./store";

const icone = (trace: ReactNode) => (
  <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {trace}
  </svg>
);

interface Onglet {
  href: string;
  texte: string;
  icone: ReactNode;
}

const OFFRES: Onglet = { href: "/", texte: "Offres", icone: icone(<><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>) };
const PARTENAIRES: Onglet = { href: "/partenaires", texte: "Partenaires", icone: icone(<path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6M2.5 20h19" />) };
const RESERVATIONS: Onglet = { href: "/reservations", texte: "Réservations", icone: icone(<><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M8.5 3v4M15.5 3v4" /></>) };
const NOTIFICATIONS: Onglet = { href: "/notifications", texte: "Messages", icone: icone(<><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4 7 8 6 8-6" /></>) };
const ESPACE: Onglet = { href: "/partenaire", texte: "Mon espace", icone: icone(<path d="M5 20V11M12 20V4M19 20v-6" />) };

const ONGLETS: Record<Role | "visiteur", Onglet[]> = {
  visiteur: [OFFRES, PARTENAIRES],
  client: [OFFRES, RESERVATIONS, NOTIFICATIONS, PARTENAIRES],
  partenaire: [OFFRES, ESPACE, PARTENAIRES],
};

/** Links in the header from tablet size up, a tab bar at the bottom on phones. */
export default function NavBar() {
  const session = useSession();
  const chemin = usePathname();
  const router = useRouter();
  const onglets = ONGLETS[session?.role ?? "visiteur"];

  return (
    <>
      <header className="sticky top-0 z-20 border-b bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link href="/" className="text-xl font-bold tracking-tight text-blue-700">
            Réservio
          </Link>
          <nav aria-label="Navigation principale" className="hidden gap-1 md:flex">
            {onglets.map((o) => (
              <Link
                key={o.href}
                href={o.href}
                aria-current={chemin === o.href ? "page" : undefined}
                className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
                  chemin === o.href ? "bg-blue-50 text-blue-800" : "text-gray-700 hover:bg-gray-100"
                }`}
              >
                {o.texte}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-2 text-sm">
            {session && (
              <>
                <span className="min-w-0 truncate text-gray-700">{session.nom}</span>
                <button
                  type="button"
                  onClick={() => {
                    fermerSession();
                    router.push("/");
                  }}
                  className="min-h-11 shrink-0 rounded-lg px-2 font-medium text-blue-700 hover:underline"
                >
                  Quitter
                </button>
              </>
            )}
            {session === null && (
              <Link href="/connexion" className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 font-medium text-white hover:bg-blue-800">
                Se connecter
              </Link>
            )}
          </div>
        </div>
      </header>

      <nav
        aria-label="Navigation principale"
        className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {onglets.map((o) => (
          <Link
            key={o.href}
            href={o.href}
            aria-current={chemin === o.href ? "page" : undefined}
            className={`flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
              chemin === o.href ? "text-blue-800" : "text-gray-600"
            }`}
          >
            <span className={`rounded-full px-4 py-0.5 ${chemin === o.href ? "bg-green-100" : ""}`}>{o.icone}</span>
            {o.texte}
          </Link>
        ))}
      </nav>
    </>
  );
>>>>>>> pvst
}
