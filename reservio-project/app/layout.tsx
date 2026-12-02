import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Réservio",
  description: "Plateforme de réservation de séjours",
};

const nav = [
  ["/catalogue", "Catalogue"], ["/reservations", "Réservations"], ["/paiements", "Paiements"],
  ["/partenaires", "Partenaires"], ["/notifications", "Notifications"], ["/clients", "Clients"],
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <header className="border-b border-zinc-200 dark:border-zinc-800">
          <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-6 py-3 text-sm">
            <Link href="/" className="font-semibold">Réservio</Link>
            {nav.map(([href, label]) => <Link key={href} href={href} className="text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white">{label}</Link>)}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
