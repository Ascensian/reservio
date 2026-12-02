import { Suspense } from "react";
import Partenaire from "@/app/client/partenaire/partenaire";
import { Flash } from "@/app/ui/kit";

export default function Page({ searchParams }: PageProps<"/partenaires">) {
  return (
    <div className="space-y-4">
      <Suspense><Flash searchParams={searchParams} /></Suspense>
      <Suspense fallback={<p className="text-sm text-zinc-500">Chargement…</p>}><Partenaire /></Suspense>
    </div>
  );
}
