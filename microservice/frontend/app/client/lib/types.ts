/**
 * Contrats de l'API (V2) tels que les renvoie l'API Gateway.
 * Le front ne connaît que ces formes JSON, jamais le code des microservices.
 */
export type TypeOffre = "HEBERGEMENT" | "ACTIVITE";
export type Role = "client" | "partenaire" | "admin";

export interface Offre {
  id: string;
  partenaireId: string;
  type: TypeOffre;
  titre: string;
  ville: string;
  prix: number;
  actif: boolean;
  suspendue: boolean;
  reservable: boolean;
  misAJourLe: string;
}

export type StatutReservation = "EN_ATTENTE" | "CONFIRMEE" | "EXPIREE" | "ANNULEE";

export interface Reservation {
  id: string;
  clientId: string;
  offreId: string;
  partenaireId: string;
  offreTitre: string;
  ville: string;
  typeOffre: TypeOffre;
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

export type ResultatPaiement = { statut: "SUCCES"; transactionId: string } | { statut: "ECHEC"; motif: string };
export interface ResultatPaiementReservation {
  reservation: Reservation;
  paiement: ResultatPaiement;
}

export interface Client {
  id: string;
  email: string;
  nom: string;
  telephone: string | null;
  dernierSejourLe: string | null;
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
  partenaireId: string;
  reservationId: string;
  montantBrut: number;
  commissionRetenue: number;
  montantNetPartenaire: number;
  datePrevueVirement: string;
  statut: "PLANIFIE" | "VERSE";
}

export interface Envoi {
  id: string;
  destinataireId: string;
  canal: "EMAIL" | "SMS";
  evenementSource: string;
  sujet: string | null;
  statutEnvoi: string;
  creeLe: string;
}

export type StatutSejour = "PREVU" | "ARRIVE" | "PARTI" | "ANNULE";
export interface Sejour {
  reservationId: string;
  offreId: string;
  partenaireId: string;
  clientId: string;
  offreTitre: string;
  dateDebut: string;
  dateFin: string;
  montant: number;
  statut: StatutSejour;
  arriveLe: string | null;
  partiLe: string | null;
}

export interface Fermeture {
  id: string;
  offreId: string;
  partenaireId: string;
  dateDebut: string;
  dateFin: string;
  motif: string;
  creeLe: string;
}

export interface Planning {
  du: string;
  au: string;
  sejours: Sejour[];
  fermetures: Fermeture[];
}

export interface TableauDeBordPms {
  date: string;
  arriveesDuJour: number;
  departsDuJour: number;
  sejoursEnCours: number;
  sejoursAVenir: number;
  nuitsReservees30Jours: number;
  chiffreAffaires30Jours: number;
}

export interface Transaction {
  id: string;
  reservationId: string;
  prestataire: string;
  referenceExterne: string | null;
  montant: number;
  montantRembourse: number;
  statut: "EN_COURS" | "SUCCES" | "ECHEC" | "REMBOURSE";
  creeLe: string;
}

export interface Statistiques {
  parStatut: { statut: StatutReservation; nombre: number; montant: number }[];
  penalitesRetenues: number;
  evenementsEnAttenteDePublication: number;
}

export interface SanteSysteme {
  statut: "UP" | "DEGRADE";
  horodatage: string;
  services: Record<string, { statut: "UP" | "DOWN"; ms: number; details?: Record<string, string> }>;
}
