import { connection } from "next/server";
import { inscrirePartenaireAction, publierOffreAction } from "@/app/actions";
import { button, input, Section, Table, Td } from "@/app/ui/kit";
import { demarrerApplication } from "@/modules/bootstrap";
import * as partenaires from "@/modules/partenaires";

/** PARTENAIRES screen: hosts sign up and publish offers to the Catalogue. */
export default async function Partenaire() {
  await connection();
  demarrerApplication();
  const liste = partenaires.listerPartenaires();

  return (
    <div className="space-y-10">
      <Section title="Partenaires" subtitle="Hébergeurs inscrits sur la plateforme">
        <Table head={["Raison sociale", "Email", "SIRET", "Inscrit le"]} empty={liste.length === 0}>
          {liste.map((p) => (
            <tr key={p.id}><Td>{p.raisonSociale}</Td><Td>{p.email}</Td><Td>{p.siret}</Td><Td>{p.inscritLe.slice(0, 10)}</Td></tr>
          ))}
        </Table>
      </Section>

      <div className="grid gap-8 md:grid-cols-2">
        <Section title="Inscrire un partenaire">
          <form action={inscrirePartenaireAction} className="space-y-2">
            <input name="raisonSociale" placeholder="Raison sociale" required className={input} />
            <input name="email" type="email" placeholder="Email" required className={input} />
            <input name="siret" placeholder="SIRET (14 chiffres)" required pattern="\d{14}" className={input} />
            <button className={button}>Inscrire</button>
          </form>
        </Section>

        <Section title="Publier une offre" subtitle="Appelle l'interface du module Catalogue">
          <form action={publierOffreAction} className="space-y-2">
            <select name="partenaireId" required className={input}>
              {liste.map((p) => <option key={p.id} value={p.id}>{p.raisonSociale}</option>)}
            </select>
            <input name="titre" placeholder="Titre" required className={input} />
            <input name="ville" placeholder="Ville" required className={input} />
            <textarea name="description" placeholder="Description" className={input} />
            <div className="grid grid-cols-2 gap-2">
              <input name="prixNuit" type="number" step="0.01" min="1" placeholder="Prix / nuit (€)" required className={input} />
              <input name="capaciteMax" type="number" min={1} max={20} placeholder="Capacité" required className={input} />
            </div>
            <button className={button}>Publier</button>
          </form>
        </Section>
      </div>
    </div>
  );
}
