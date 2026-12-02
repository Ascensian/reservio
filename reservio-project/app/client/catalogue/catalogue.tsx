import { connection } from "next/server";
import { reserverAction } from "@/app/actions";
import { button, input, Section } from "@/app/ui/kit";
import { demarrerApplication } from "@/modules/bootstrap";
import * as catalogue from "@/modules/catalogue";
import * as clients from "@/modules/clients";
import * as reservation from "@/modules/reservation";
import { formatEuros } from "@/modules/shared/kernel";

/** CATALOGUE screen: published stays, with a booking form (goes to the Réservation module). */
export default async function Catalogue({ ville, voyageurs }: { ville?: string; voyageurs?: number }) {
  await connection();
  demarrerApplication();
  const offres = catalogue.rechercherOffres({ ville, voyageurs });
  const listeClients = clients.listerClients();
  const dateMin = reservation.premiereDateArrivee();

  return (
    <Section title="Offres de séjour" subtitle={`${offres.length} offre(s) publiée(s)`}>
      <form className="flex flex-wrap gap-2">
        <input name="ville" defaultValue={ville} placeholder="Ville" className={`${input} max-w-48`} />
        <input name="voyageurs" type="number" min={1} defaultValue={voyageurs} placeholder="Voyageurs" className={`${input} max-w-32`} />
        <button className={button}>Rechercher</button>
      </form>
      <div className="grid gap-4 md:grid-cols-2">
        {offres.map((o) => (
          <article key={o.id} className="space-y-2 rounded border border-zinc-200 p-4 dark:border-zinc-800">
            <h3 className="font-semibold">{o.titre}</h3>
            <p className="text-sm text-zinc-500">{o.ville} · jusqu&apos;à {o.capaciteMax} voyageurs · {formatEuros(o.prixNuitCents)} / nuit</p>
            <p className="text-sm">{o.description}</p>
            <form action={reserverAction} className="grid grid-cols-2 gap-2 pt-2">
              <input type="hidden" name="offreId" value={o.id} />
              <select name="clientId" required className={`${input} col-span-2`}>
                {listeClients.map((c) => <option key={c.id} value={c.id}>{c.prenom} {c.nom}</option>)}
              </select>
              <label className="text-xs">Arrivée<input type="date" name="dateArrivee" min={dateMin} required className={input} /></label>
              <label className="text-xs">Départ<input type="date" name="dateDepart" min={dateMin} required className={input} /></label>
              <label className="text-xs">Voyageurs<input type="number" name="voyageurs" min={1} max={o.capaciteMax} defaultValue={1} className={input} /></label>
              <button className={`${button} self-end`}>Réserver</button>
            </form>
          </article>
        ))}
      </div>
    </Section>
  );
}
