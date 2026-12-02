import { Suspense } from "react";
import Catalogue from "@/app/client/catalogue/catalogue";
import { Flash } from "@/app/ui/kit";

async function Resultats({ searchParams }: { searchParams: PageProps<"/catalogue">["searchParams"] }) {
  const { ville, voyageurs } = await searchParams;
  return <Catalogue ville={typeof ville === "string" && ville ? ville : undefined} voyageurs={Number(voyageurs) || undefined} />;
}

export default function Page({ searchParams }: PageProps<"/catalogue">) {
  return (
    <div className="space-y-4">
      <Suspense><Flash searchParams={searchParams} /></Suspense>
      <Suspense fallback={<p className="text-sm text-zinc-500">Chargement…</p>}><Resultats searchParams={searchParams} /></Suspense>
    </div>
  );
}
