import { Suspense } from "react";
import Clients from "@/app/client/clients/clients";
import { Flash } from "@/app/ui/kit";

export default function Page({ searchParams }: PageProps<"/clients">) {
  return (
    <div className="space-y-4">
      <Suspense><Flash searchParams={searchParams} /></Suspense>
      <Suspense fallback={<p className="text-sm text-zinc-500">Chargement…</p>}><Clients /></Suspense>
    </div>
  );
}
