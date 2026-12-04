/**
 * CATALOGUE module, public interface: the search (ADR-003, CQRS).
 * It owns no data: its tables are copies, only written by the events of Partenaires (offers)
 * and Réservation (booked nights). They can lag behind by a moment: Réservation has the last word on dates (R1).
 *
 * services/catalogue does the same job on Elasticsearch. When the API Gateway runs, it sends the search there
 * and comes back to this module if that service is down.
 */
import type { Offre, OffreEvenement, TypeOffre } from "../partenaires";
import type { NuiteesEvenement } from "../reservation";
import { eventBus } from "../shared/event-bus";
import { ajouterJours, ErreurMetier, exigerJour, exigerUuid, joursEntre } from "../shared/kernel";
import { nuiteesRepo, offresRepo, type OffreRow } from "./internal";

export type { Offre, TypeOffre };

/** Longest stay that can be searched, same as DUREE_MAX_NUITS in Réservation. */
const DUREE_MAX_NUITS = 30;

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

/** Any offer, including withdrawn ones (history, display of past bookings). */
export async function lireOffre(offreId: string): Promise<Offre | null> {
  const r = await offresRepo.parId(exigerUuid(offreId, "offreId"));
  return r ? versOffre(r) : null;
}

/** Raw query parameters of GET /api/offres. An empty value is ignored. */
export interface CriteresRecherche {
  /** Words from the title or the city, without regard to accents or case. */
  q?: string | null;
  ville?: string | null;
  type?: string | null;
  prixMin?: string | null;
  prixMax?: string | null;
  /** Only offers free on these dates. dateFin is the day of departure (dateDebut + 1 by default). */
  dateDebut?: string | null;
  dateFin?: string | null;
}

function prix(valeur: string | null | undefined, champ: string): number | undefined {
  if (!valeur) return undefined;
  const n = Number(valeur);
  if (!Number.isFinite(n) || n < 0) throw new ErreurMetier("PARAMETRE_INVALIDE", `${champ} doit être un nombre positif ou nul.`);
  return n;
}

/** Active offers that match every criterion. */
export async function rechercherOffres(c: CriteresRecherche = {}): Promise<Offre[]> {
  if (c.type && c.type !== "HEBERGEMENT" && c.type !== "ACTIVITE")
    throw new ErreurMetier("PARAMETRE_INVALIDE", "type doit valoir HEBERGEMENT ou ACTIVITE.");
  if (c.dateFin && !c.dateDebut) throw new ErreurMetier("DATES_INVALIDES", "dateFin demande aussi dateDebut.");

  const debut = c.dateDebut ? exigerJour(c.dateDebut, "dateDebut") : undefined;
  const fin = debut && (c.dateFin ? exigerJour(c.dateFin, "dateFin") : ajouterJours(debut, 1));
  if (debut && fin) {
    const nuits = joursEntre(debut, fin);
    if (nuits < 1) throw new ErreurMetier("DATES_INVALIDES", "La date de fin doit être après la date de début.");
    if (nuits > DUREE_MAX_NUITS) throw new ErreurMetier("DATES_INVALIDES", `La recherche couvre au maximum ${DUREE_MAX_NUITS} nuits.`);
  }

  const rows = await offresRepo.rechercher({
    p_q: c.q?.trim() || undefined,
    p_ville: c.ville?.trim() || undefined,
    p_type: c.type || undefined,
    p_prix_min: prix(c.prixMin, "prixMin"),
    p_prix_max: prix(c.prixMax, "prixMax"),
    p_debut: debut,
    p_fin: fin,
  });
  return rows.map(versOffre);
}

/** Subscribes the copies to the events that keep them up to date. */
export function demarrerCatalogue() {
  for (const type of ["OffrePubliee", "OffreRetiree"] as const)
    eventBus.subscribe<OffreEvenement>(type, (e) => offresRepo.enregistrer(e));
  eventBus.subscribe<NuiteesEvenement>("NuiteesBloquees", (e) => nuiteesRepo.bloquer(e.offreId, e.nuits));
  eventBus.subscribe<NuiteesEvenement>("NuiteesLiberees", (e) => nuiteesRepo.liberer(e.offreId, e.nuits));
  eventBus.subscribe<NuiteesEvenement>("NuiteesSynchronisees", (e) => nuiteesRepo.remplacer(e.offreId, e.nuits));
}
