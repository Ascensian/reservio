import { Suspense } from "react";
import Reservation from "@/app/client/reservation/reservation";
import { Flash } from "@/app/ui/kit";

export default function Page({ searchParams }: PageProps<"/reservations">) {
  return (
    <div className="space-y-4">
      <Suspense><Flash searchParams={searchParams} /></Suspense>
      <Suspense fallback={<p className="text-sm text-zinc-500">Chargement…</p>}><Reservation /></Suspense>
    </div>
  );
}
