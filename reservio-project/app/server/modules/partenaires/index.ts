/**
 * PARTENAIRES module, public interface.
 * Hosts and activity providers: sign-up, offer publication (→ Catalogue), commission rate (R5).
 */
import * as catalogue from "../catalogue";
import { ErreurMetier, exigerUuid } from "../shared/kernel";
import { comptesRepo, type CompteRow } from "./internal";

export interface Partenaire {
  id: string;
  raisonSociale: string;
  emailContact: string;
  ibanMasque: string | null;
  /** R5: percentage kept by the platform (15 by default). */
  tauxCommission: number;
  creeLe: string;
}

const versPartenaire = (r: CompteRow): Partenaire => ({
  id: r.id,
  raisonSociale: r.raison_sociale,
  emailContact: r.email_contact,
  ibanMasque: r.iban_masque,
  tauxCommission: Number(r.taux_commission),
  creeLe: r.cree_le,
});

/** Only a masked IBAN is stored: "FR76 **** 1234". */
export function masquerIban(iban: string): string {
  const brut = iban.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(brut)) throw new ErreurMetier("PARAMETRE_INVALIDE", "IBAN invalide.");
  return `${brut.slice(0, 4)} **** ${brut.slice(-4)}`;
}

export async function inscrirePartenaire(input: { raisonSociale: string; emailContact: string; iban?: string; authUserId?: string }): Promise<Partenaire> {
  if (!input.raisonSociale?.trim()) throw new ErreurMetier("PARAMETRE_INVALIDE", "La raison sociale est obligatoire.");
  const email = input.emailContact?.trim().toLowerCase();
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new ErreurMetier("PARAMETRE_INVALIDE", "Email de contact invalide.");
  return versPartenaire(
    await comptesRepo.inserer({
      raison_sociale: input.raisonSociale.trim(),
      email_contact: email,
      iban_masque: input.iban ? masquerIban(input.iban) : null,
      ...(input.authUserId ? { id: exigerUuid(input.authUserId, "authUserId") } : {}),
    }),
  );
}

export async function lirePartenaire(id: string): Promise<Partenaire | null> {
  const r = await comptesRepo.parId(exigerUuid(id, "partenaireId"));
  return r ? versPartenaire(r) : null;
}

/** Demo login (V1 has no authentication). Emails are stored in lower case. */
export async function trouverPartenaireParEmail(email: string): Promise<Partenaire | null> {
  const r = await comptesRepo.parEmail(email.trim().toLowerCase());
  return r ? versPartenaire(r) : null;
}

export async function listerPartenaires(): Promise<Partenaire[]> {
  return (await comptesRepo.lister()).map(versPartenaire);
}

async function exigerPartenaire(id: string): Promise<Partenaire> {
  const p = await lirePartenaire(id);
  if (!p) throw new ErreurMetier("PARTENAIRE_INTROUVABLE", "Partenaire introuvable.", 404);
  return p;
}

/** "publie l'offre": checks the partner, then calls Catalogue's interface. */
export async function publierOffre(partenaireId: string, offre: Omit<catalogue.PublicationOffre, "partenaireId">) {
  await exigerPartenaire(partenaireId);
  return catalogue.publierOffre({ ...offre, partenaireId });
}

export async function retirerOffre(partenaireId: string, offreId: string) {
  await exigerPartenaire(partenaireId);
  return catalogue.desactiverOffre(offreId, partenaireId);
}

export async function listerOffres(partenaireId: string) {
  await exigerPartenaire(partenaireId);
  return catalogue.listerOffresDuPartenaire(partenaireId);
}

/** R5: used by Paiement to compute the commission on a payout. */
export async function lireTauxCommission(partenaireId: string): Promise<number> {
  return (await exigerPartenaire(partenaireId)).tauxCommission;
}
