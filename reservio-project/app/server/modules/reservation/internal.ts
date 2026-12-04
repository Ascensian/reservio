// INTERNAL to Réservation: the only code that touches the `reservation` schema.
import type { OffreEvenement } from "../partenaires";
import { db, verifier } from "../shared/db";
import { singleton } from "../shared/kernel";
import type { PaiementPort } from "./ports";

export type StatutReservation = "EN_ATTENTE" | "CONFIRMEE" | "EXPIREE" | "ANNULEE";

export interface ReservationRow {
  id: string;
  client_id: string;
  offre_id: string;
  date_debut: string;
  date_fin: string;
  prix_unitaire_fige: number;
  montant_total: number;
  statut: StatutReservation;
  expire_le: string;
  annulee_le: string | null;
  penalite_annulation: number | null;
  cree_le: string;
}

const reservations = () => db("reservation").from("reservations");
const rpc = () => db("reservation");

export const reservationsRepo = {
  /** R1 + R3 in one SQL transaction (see 002_fonctions_securite.sql). */
  async creer(p: { clientId: string; offreId: string; dateDebut: string; dateFin: string; prixUnitaire: number }) {
    return verifier<ReservationRow>(
      await rpc().rpc("creer_reservation", {
        p_client_id: p.clientId,
        p_offre_id: p.offreId,
        p_date_debut: p.dateDebut,
        p_date_fin: p.dateFin,
        p_prix_unitaire: p.prixUnitaire,
      }),
    );
  },
  async confirmer(id: string) {
    return verifier<ReservationRow>(await rpc().rpc("confirmer_reservation", { p_id: id }));
  },
  /** R4. Raises RESERVATION_INTROUVABLE, RESERVATION_NON_ANNULABLE or SEJOUR_COMMENCE. */
  async annuler(id: string) {
    return verifier<ReservationRow>(await rpc().rpc("annuler_reservation", { p_id: id }));
  },
  /** R2: expires unpaid bookings older than 15 minutes. */
  async expirer() {
    return verifier<number>(await rpc().rpc("expirer_reservations"));
  },
  async parId(id: string) {
    return verifier<ReservationRow | null>(await reservations().select().eq("id", id).maybeSingle());
  },
  async parClient(clientId: string) {
    return verifier<ReservationRow[]>(
      await reservations().select().eq("client_id", clientId).order("cree_le", { ascending: false }),
    );
  },
};

/** What Réservation needs to know about an offer. Copied from Partenaires by events. */
interface OffreRow {
  id: string;
  partenaire_id: string;
  type_offre: "HEBERGEMENT" | "ACTIVITE";
  titre: string;
  ville: string;
  prix_nuit_ou_unite: number;
  actif: boolean;
  mis_a_jour_le: string;
}

const offres = () => db("reservation").from("offres");

export const offresRepo = {
  async parId(id: string) {
    return verifier<OffreRow | null>(await offres().select().eq("id", id).maybeSingle());
  },
  async enregistrer(e: OffreEvenement) {
    const ligne: OffreRow = {
      id: e.offreId, partenaire_id: e.partenaireId, type_offre: e.typeOffre, titre: e.titre, ville: e.ville,
      prix_nuit_ou_unite: e.prix, actif: e.actif, mis_a_jour_le: e.misAJourLe,
    };
    verifier(await offres().upsert(ligne));
  },
};

export const deps = singleton("reservation.deps", () => ({ paiement: null as PaiementPort | null }));
