"use server";
/**
 * Application layer: the server actions behind the forms.
 * Actions may compose several modules' PUBLIC interfaces. They never touch a module's internals.
 */
import { redirect } from "next/navigation";
import { demarrerApplication } from "@/modules/bootstrap";
import * as clients from "@/modules/clients";
import * as partenaires from "@/modules/partenaires";
import * as reservation from "@/modules/reservation";
import { ErreurMetier } from "@/modules/shared/kernel";

const txt = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const int = (f: FormData, k: string) => Number.parseInt(txt(f, k), 10);
const euros = (f: FormData, k: string) => Math.round(Number.parseFloat(txt(f, k).replace(",", ".")) * 100);

/** Runs the use case, then goes back to `page` with a success or error message. */
async function executer(page: string, action: () => Promise<string> | string): Promise<never> {
  demarrerApplication();
  let url: string;
  try {
    url = `${page}?ok=${encodeURIComponent(await action())}`;
  } catch (err) {
    if (!(err instanceof ErreurMetier)) throw err;
    url = `${page}?erreur=${encodeURIComponent(err.message)}`;
  }
  redirect(url);
}

export async function inscrireClientAction(form: FormData) {
  await executer("/clients", () => {
    const c = clients.inscrireClient({ prenom: txt(form, "prenom"), nom: txt(form, "nom"), email: txt(form, "email"), telephone: txt(form, "telephone") || undefined });
    return `Client ${c.prenom} ${c.nom} inscrit.`;
  });
}

export async function inscrirePartenaireAction(form: FormData) {
  await executer("/partenaires", () => {
    const p = partenaires.inscrirePartenaire({ raisonSociale: txt(form, "raisonSociale"), email: txt(form, "email"), siret: txt(form, "siret") });
    return `Partenaire ${p.raisonSociale} inscrit.`;
  });
}

export async function publierOffreAction(form: FormData) {
  await executer("/partenaires", () => {
    const o = partenaires.publierOffre(txt(form, "partenaireId"), {
      titre: txt(form, "titre"),
      ville: txt(form, "ville"),
      description: txt(form, "description"),
      prixNuitCents: euros(form, "prixNuit"),
      capaciteMax: int(form, "capaciteMax"),
    });
    return `Offre « ${o.titre} » publiée au catalogue.`;
  });
}

export async function reserverAction(form: FormData) {
  await executer("/reservations", async () => {
    // Clients isn't linked to Réservation in the logical view: the application layer reads the contact.
    const client = clients.lireClient(txt(form, "clientId"));
    if (!client) throw new ErreurMetier("Choisissez un client existant.");
    const r = await reservation.reserver({
      clientId: client.id,
      contact: { nom: `${client.prenom} ${client.nom}`, email: client.email },
      offreId: txt(form, "offreId"),
      dateArrivee: txt(form, "dateArrivee"),
      dateDepart: txt(form, "dateDepart"),
      voyageurs: int(form, "voyageurs"),
    });
    if (r.statut === "PAIEMENT_REFUSE") throw new ErreurMetier(`Paiement refusé : ${r.motifRefus}`);
    return `Réservation ${r.id} confirmée.`;
  });
}

export async function annulerReservationAction(form: FormData) {
  await executer("/reservations", async () => {
    const r = await reservation.annuler(txt(form, "reservationId"));
    return `Réservation ${r.id} annulée.`;
  });
}
