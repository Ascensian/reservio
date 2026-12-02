import { connection } from "next/server";
import { inscrireClientAction } from "@/app/actions";
import { button, input, Section, Table, Td } from "@/app/ui/kit";
import { demarrerApplication } from "@/modules/bootstrap";
import * as clients from "@/modules/clients";

/** CLIENTS screen: traveller accounts. */
export default async function Clients() {
  await connection();
  demarrerApplication();
  const liste = clients.listerClients();

  return (
    <div className="grid gap-8 md:grid-cols-[2fr_1fr]">
      <Section title="Clients" subtitle="Voyageurs inscrits">
        <Table head={["Nom", "Email", "Téléphone", "Inscrit le"]} empty={liste.length === 0}>
          {liste.map((c) => (
            <tr key={c.id}><Td>{c.prenom} {c.nom}</Td><Td>{c.email}</Td><Td>{c.telephone ?? "—"}</Td><Td>{c.inscritLe.slice(0, 10)}</Td></tr>
          ))}
        </Table>
      </Section>
      <Section title="Inscrire un client">
        <form action={inscrireClientAction} className="space-y-2">
          <input name="prenom" placeholder="Prénom" required className={input} />
          <input name="nom" placeholder="Nom" required className={input} />
          <input name="email" type="email" placeholder="Email" required className={input} />
          <input name="telephone" placeholder="Téléphone (optionnel)" className={input} />
          <button className={button}>Inscrire</button>
        </form>
      </Section>
    </div>
  );
}
