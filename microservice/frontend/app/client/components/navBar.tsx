"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { fermerSession, useSession, useSessionErreur, type Role } from "./store";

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
const PARTENAIRES: Onglet = { href: "/client/partenaires", texte: "Partenaires", icone: icone(<path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6M2.5 20h19" />) };
const RESERVATIONS: Onglet = { href: "/client/reservation", texte: "Réservations", icone: icone(<><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M8.5 3v4M15.5 3v4" /></>) };
const NOTIFICATIONS: Onglet = { href: "/client/notifications", texte: "Messages", icone: icone(<><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4 7 8 6 8-6" /></>) };
const ESPACE: Onglet = { href: "/client/partenaire", texte: "Mon espace", icone: icone(<path d="M5 20V11M12 20V4M19 20v-6" />) };
const PMS: Onglet = { href: "/client/pms", texte: "Planning PMS", icone: icone(<><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 14h2M13 14h2M9 17h2" /></>) };
const ADMIN: Onglet = { href: "/client/admin", texte: "Administration", icone: icone(<><path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6Z" /><path d="m9 12 2 2 4-4" /></>) };

const ONGLETS: Record<Role | "visiteur", Onglet[]> = {
  visiteur: [OFFRES, PARTENAIRES],
  client: [OFFRES, RESERVATIONS, NOTIFICATIONS, PARTENAIRES],
  partenaire: [OFFRES, ESPACE, PMS, PARTENAIRES],
  admin: [OFFRES, ADMIN, PARTENAIRES],
};

/** Links in the header from tablet size up, a tab bar at the bottom on phones. */
export default function NavBar() {
  const session = useSession();
  const erreurSession = useSessionErreur();
  const [erreurDeconnexion, setErreurDeconnexion] = useState<string | null>(null);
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
                {session.role !== "client" && (
                  <span className="hidden shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800 sm:inline">
                    {session.role}
                  </span>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await fermerSession();
                      setErreurDeconnexion(null);
                      router.push("/");
                    } catch (err) {
                      console.error("[session] Déconnexion échouée", err);
                      setErreurDeconnexion("Déconnexion impossible. Réessayez.");
                    }
                  }}
                  className="min-h-11 shrink-0 rounded-lg px-2 font-medium text-blue-700 hover:underline"
                >
                  Quitter
                </button>
              </>
            )}
            {session === null && (
              <Link href="/client/connexion" className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 font-medium text-white hover:bg-blue-800">
                Se connecter
              </Link>
            )}
          </div>
        </div>
      </header>
      {(erreurSession || erreurDeconnexion) && <p role="alert" className="bg-red-50 px-4 py-2 text-sm text-red-800">{erreurSession || erreurDeconnexion}</p>}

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
}
