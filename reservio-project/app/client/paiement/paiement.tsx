import { connection } from "next/server";
import { Badge, Section, Table, Td } from "@/app/ui/kit";
import { demarrerApplication } from "@/modules/bootstrap";
import * as paiement from "@/modules/paiement";
import { formatEuros } from "@/modules/shared/kernel";

/** PAIEMENT screen: transactions sent to the external payment provider. */
export default async function Paiement() {
  await connection();
  demarrerApplication();
  const liste = paiement.listerTransactions();

  return (
    <Section title="Transactions" subtitle={`Prestataire simulé : tout paiement au-delà de ${formatEuros(paiement.PLAFOND_SIMULE_CENTS)} est refusé.`}>
      <Table head={["Transaction", "Réservation", "Montant", "Remboursé", "Statut", "Réf. prestataire"]} empty={liste.length === 0}>
        {liste.map((t) => (
          <tr key={t.id}>
            <Td><code className="text-xs">{t.id}</code></Td>
            <Td><code className="text-xs">{t.reservationId}</code></Td>
            <Td>{formatEuros(t.montantCents)}</Td>
            <Td>{formatEuros(t.montantRembourseCents)}</Td>
            <Td><Badge value={t.statut} />{t.motifRefus && <p className="text-xs text-red-700">{t.motifRefus}</p>}</Td>
            <Td><code className="text-xs">{t.referencePrestataire ?? "—"}</code></Td>
          </tr>
        ))}
      </Table>
    </Section>
  );
}
