import { Suspense } from "react";
import Paiement from "@/app/client/paiement/paiement";
import { Flash } from "@/app/ui/kit";

export default function Page({ searchParams }: PageProps<"/paiements">) {
  return (
    <div className="space-y-4">
      <Suspense><Flash searchParams={searchParams} /></Suspense>
      <Suspense fallback={<p className="text-sm text-zinc-500">Chargement…</p>}><Paiement /></Suspense>
    </div>
  );
}
