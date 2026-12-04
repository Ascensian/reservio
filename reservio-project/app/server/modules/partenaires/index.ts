/**
 * PARTENAIRES module, public interface.
 * Hosts and activity providers: sign-up, their offers, commission rate (R5).
 * Partenaires OWNS the offers. Catalogue and Réservation keep copies, updated by OffrePubliee / OffreRetiree.
 */
import { arrondi2, ErreurMetier, exigerUuid } from "../shared/kernel";
import { livrerEvenements } from "../shared/outbox";
import type { TypeOffre } from "./events";
import { comptesRepo, offresRepo, type CompteRow, type OffreRow } from "./internal";

export type { OffreEvenement, TypeOffre } from "./events";

export interface Partenaire {
  id: string;
  raisonSociale: string;
  emailContact: string;
  ibanMasque: string | null;
  /** R5: percentage kept by the platform (15 by default). */
  tauxCommission: number;
  creeLe: string;
}

/** What any visitor may see: no IBAN, no commission rate. */
export type PartenairePublic = Pick<Partenaire, "id" | "raisonSociale" | "emailContact">;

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

export async function inscrirePartenaire(input: {
  authUserId: string;
  raisonSociale: string;
  emailContact: string;
  iban?: string;
}): Promise<Partenaire> {
  if (!input.raisonSociale?.trim()) throw new ErreurMetier("PARAMETRE_INVALIDE", "La raison sociale est obligatoire.");
  const email = input.emailContact?.trim().toLowerCase();
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new ErreurMetier("PARAMETRE_INVALIDE", "Email de contact invalide.");
  return versPartenaire(
    await comptesRepo.inserer({
      auth_user_id: input.authUserId,
      raison_sociale: input.raisonSociale.trim(),
      email_contact: email,
      iban_masque: input.iban ? masquerIban(input.iban) : null,
    }),
  );
}

export async function lirePartenaire(id: string): Promise<Partenaire | null> {
  const r = await comptesRepo.parId(exigerUuid(id, "partenaireId"));
  return r ? versPartenaire(r) : null;
}

/** The partner who owns this Supabase Auth login. */
export async function trouverPartenaireParAuth(authUserId: string): Promise<Partenaire | null> {
  const r = await comptesRepo.parAuth(authUserId);
  return r ? versPartenaire(r) : null;
}

export async function listerPartenaires(): Promise<PartenairePublic[]> {
  return (await comptesRepo.lister()).map((r) => ({ id: r.id, raisonSociale: r.raison_sociale, emailContact: r.email_contact }));
}

async function exigerPartenaire(id: string): Promise<Partenaire> {
  const p = await lirePartenaire(id);
  if (!p) throw new ErreurMetier("PARTENAIRE_INTROUVABLE", "Partenaire introuvable.", 404);
  return p;
}

export interface Offre {
  id: string;
  partenaireId: string;
  type: TypeOffre;
  titre: string;
  ville: string;
  /** Price per night (HEBERGEMENT) or per unit (ACTIVITE), in euros. */
  prix: number;
  actif: boolean;
  misAJourLe: string;
}

const versOffre = (r: OffreRow): Offre => ({
  id: r.id,
  partenaireId: r.partenaire_id,
  type: r.type_offre,
  titre: r.titre,
  ville: r.ville,
  prix: Number(r.prix_nuit_ou_unite),
  actif: r.actif,
  misAJourLe: r.mis_a_jour_le,
});

export interface PublicationOffre {
  type: TypeOffre;
  titre: string;
  ville: string;
  prix: number;
}

export async function publierOffre(partenaireId: string, o: PublicationOffre): Promise<Offre> {
  await exigerPartenaire(partenaireId);
  if (o.type !== "HEBERGEMENT" && o.type !== "ACTIVITE")
    throw new ErreurMetier("PARAMETRE_INVALIDE", "type doit valoir HEBERGEMENT ou ACTIVITE.");
  if (!o.titre?.trim()) throw new ErreurMetier("PARAMETRE_INVALIDE", "Le titre est obligatoire.");
  if (!o.ville?.trim()) throw new ErreurMetier("PARAMETRE_INVALIDE", "La ville est obligatoire.");
  if (typeof o.prix !== "number" || !Number.isFinite(o.prix) || o.prix < 0)
    throw new ErreurMetier("PARAMETRE_INVALIDE", "Le prix doit être un nombre positif ou nul.");

  const row = await offresRepo.inserer({
    partenaire_id: partenaireId,
    type_offre: o.type,
    titre: o.titre.trim(),
    ville: o.ville.trim(),
    prix_nuit_ou_unite: arrondi2(o.prix),
  });
  await livrerEvenements();
  return versOffre(row);
}

export async function retirerOffre(partenaireId: string, offreId: string): Promise<Offre> {
  const row = await offresRepo.desactiver(exigerUuid(offreId, "offreId"), exigerUuid(partenaireId, "partenaireId"));
  if (!row) throw new ErreurMetier("OFFRE_INTROUVABLE", "Offre introuvable pour ce partenaire.", 404);
  await livrerEvenements();
  return versOffre(row);
}

/** All the partner's offers, including withdrawn ones. */
export async function listerOffres(partenaireId: string): Promise<Offre[]> {
  await exigerPartenaire(partenaireId);
  return (await offresRepo.parPartenaire(partenaireId)).map(versOffre);
}

/** R5: used by Paiement to compute the commission on a payout. */
export async function lireTauxCommission(partenaireId: string): Promise<number> {
  return (await exigerPartenaire(partenaireId)).tauxCommission;
}
