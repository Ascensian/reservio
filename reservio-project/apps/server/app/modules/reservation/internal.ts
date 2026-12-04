// INTERNAL to Réservation: the only code that touches the `reservation` schema.
import { db, verifier } from "../shared/db";
import { singleton } from "../shared/kernel";
import type { StatutReservation } from "@reservio/contracts";
import type { PaiementPort } from "./ports";

export type { StatutReservation } from "@reservio/contracts";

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
  /** R7: end date of the client's latest CONFIRMEE booking. */
  async dernierSejour(clientId: string) {
    const r = verifier<Pick<ReservationRow, "date_fin"> | null>(
      await reservations()
        .select("date_fin")
        .eq("client_id", clientId)
        .eq("statut", "CONFIRMEE")
        .order("date_fin", { ascending: false })
        .limit(1)
        .maybeSingle(),
    );
    return r?.date_fin ?? null;
  },
  async parClient(clientId: string) {
    return verifier<ReservationRow[]>(
      await reservations().select().eq("client_id", clientId).order("cree_le", { ascending: false }),
    );
  },
};

export const deps = singleton("reservation.deps", () => ({ paiement: null as PaiementPort | null }));
