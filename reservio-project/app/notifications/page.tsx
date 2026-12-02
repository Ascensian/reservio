import { Suspense } from "react";
import Notification from "@/app/client/notification/notification";
import { Flash } from "@/app/ui/kit";

export default function Page({ searchParams }: PageProps<"/notifications">) {
  return (
    <div className="space-y-4">
      <Suspense><Flash searchParams={searchParams} /></Suspense>
      <Suspense fallback={<p className="text-sm text-zinc-500">Chargement…</p>}><Notification /></Suspense>
    </div>
  );
}
