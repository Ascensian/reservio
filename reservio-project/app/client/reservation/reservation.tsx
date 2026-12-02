import { connection } from "next/server";
import { annulerReservationAction } from "@/app/actions";
import { Badge, Section, Table, Td } from "@/app/ui/kit";
import { demarrerApplication } from "@/modules/bootstrap";
import * as reservation from "@/modules/reservation";
import { formatEuros } from "@/modules/shared/kernel";

/** RÉSERVATION screen (core module): bookings and their lifecycle. */
export default async function Reservation() {
  await connection();
  demarrerApplication();
  const liste = reservation.listerReservations();

  return (
    <Section
      title="Réservations"
      subtitle={`Annulation gratuite jusqu'à ${reservation.DELAI_ANNULATION_GRATUITE_JOURS} jours avant l'arrivée · séjour de ${reservation.DUREE_MAX_NUITS} nuits maximum`}
    >
      <Table head={["Réf.", "Client", "Séjour", "Dates", "Montant", "Statut", ""]} empty={liste.length === 0}>
        {liste.map((r) => (
          <tr key={r.id}>
            <Td><code className="text-xs">{r.id}</code></Td>
            <Td>{r.contact.nom}</Td>
            <Td>{r.offreTitre} <span className="text-zinc-500">({r.ville})</span></Td>
            <Td>{r.dateArrivee} → {r.dateDepart}<br /><span className="text-xs text-zinc-500">{r.nuits} nuit(s), {r.voyageurs} voyageur(s)</span></Td>
            <Td>{formatEuros(r.montantCents)}</Td>
            <Td><Badge value={r.statut} />{r.motifRefus && <p className="text-xs text-red-700">{r.motifRefus}</p>}</Td>
            <Td>
              {r.statut === "CONFIRMEE" && (
                <form action={annulerReservationAction}>
                  <input type="hidden" name="reservationId" value={r.id} />
                  <button className="text-sm text-red-700 underline">Annuler</button>
                </form>
              )}
            </Td>
          </tr>
        ))}
      </Table>
    </Section>
  );
}
