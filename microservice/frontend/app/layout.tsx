import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Suspense } from "react";
import NavBar from "@/app/client/components/navBar";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Réservio", template: "%s · Réservio" },
  description: "Réservez des séjours et des activités en France.",
};

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#fffdf6" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${geistSans.variable} antialiased`}>
      <body className="min-h-dvh">
        <Suspense fallback={<div className="h-16 border-b bg-white" />}>
          <NavBar />
        </Suspense>
        {/* Bottom padding on phones: room for the fixed tab bar. */}
        <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-32 sm:px-6 md:pt-10 md:pb-16">{children}</main>
      </body>
    </html>
  );
}
