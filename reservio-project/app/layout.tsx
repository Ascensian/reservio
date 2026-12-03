import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Réservio API",
  description: "Backend of the Réservio stay booking platform",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
