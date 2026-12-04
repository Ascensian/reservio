import type { Reservation } from "@/app/client/models";
import { envoyer, lire, payer } from "./httpRepository";

export const creerReservation = (details: {
  clientId: string;
  offreId: string;
  dateDebut: string;
  dateFin?: string;
}) => envoyer<Reservation>("/reservations", details);

export const listerReservationsClient = (clientId: string, signal?: AbortSignal) =>
  lire<Reservation[]>(`/clients/${clientId}/reservations`, signal);

export const payerReservation = (id: string) => payer(id);

export const annulerReservation = (id: string) =>
  envoyer<Reservation>(`/reservations/${id}/annulation`);

