export type TypeOffre = "HEBERGEMENT" | "ACTIVITE";
export type Role = "client" | "partenaire";

export interface Session {
  role: Role;
  id: string;
  nom: string;
  email: string;
}

export interface Offre {
  id: string;
  partenaireId: string;
  type: TypeOffre;
  titre: string;
  ville: string;
  prix: number;
  actif: boolean;
  misAJourLe: string;
}

export interface Client {
  id: string;
  email: string;
  nom: string;
  telephone: string | null;
  dernierSejourLe: string | null;
  creeLe: string;
}

export interface Envoi {
  id: string;
  canal: "EMAIL" | "SMS";
  evenementSource: string;
  statutEnvoi: string;
  creeLe: string;
}

export interface Partenaire {
  id: string;
  raisonSociale: string;
  emailContact: string;
  ibanMasque: string | null;
  tauxCommission: number;
  creeLe: string;
}

export interface Reversement {
  id: string;
  reservationId: string;
  montantBrut: number;
  commissionRetenue: number;
  montantNetPartenaire: number;
  datePrevueVirement: string;
  statut: "PLANIFIE" | "VERSE";
}

export type StatutReservation = "EN_ATTENTE" | "CONFIRMEE" | "EXPIREE" | "ANNULEE";

export interface Reservation {
  id: string;
  clientId: string;
  offreId: string;
  dateDebut: string;
  dateFin: string;
  nuits: number;
  prixUnitaireFige: number;
  montantTotal: number;
  statut: StatutReservation;
  expireLe: string;
  annuleeLe: string | null;
  penaliteAnnulation: number;
  creeLe: string;
}

export type ResultatPaiement =
  | { statut: "SUCCES"; transactionId: string }
  | { statut: "ECHEC"; motif: string };

export interface ResultatPaiementReservation {
  reservation: Reservation;
  paiement: ResultatPaiement;
}
