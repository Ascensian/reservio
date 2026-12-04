import type { Offre, Reservation, Role } from "@reservio/contracts";

export type {
  Client,
  Envoi,
  Offre,
  Partenaire,
  Reservation,
  ResultatPaiement,
  ResultatPaiementReservation,
  Reversement,
  Role,
  Session,
  StatutReservation,
  TypeOffre,
} from "@reservio/contracts";

export interface ReservationLigne {
  reservation: Reservation;
  offre: Offre | null;
}

export interface MessageAction {
  type: "succes" | "erreur";
  texte: string;
}

export interface Connexion {
  role: Role;
  email: string;
  password: string;
}

export interface Inscription {
  role: Role;
  nom: string;
  email: string;
  password: string;
  telephone?: string;
  iban?: string;
}

export interface PartenairePublic {
  id: string;
  raisonSociale: string;
  emailContact: string;
}
