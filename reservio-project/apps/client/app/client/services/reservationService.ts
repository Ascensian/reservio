import type { ReservationLigne } from "@/app/client/models";
import * as catalogueRepository from "@/app/client/repositories/catalogueRepository";
import * as reservationRepository from "@/app/client/repositories/reservationRepository";

export const creerReservation = reservationRepository.creerReservation;
export const payerReservation = reservationRepository.payerReservation;
export const annulerReservation = reservationRepository.annulerReservation;

export async function listerAvecOffres(clientId: string, signal: AbortSignal): Promise<ReservationLigne[]> {
  const reservations = await reservationRepository.listerReservationsClient(clientId, signal);
  const ids = [...new Set(reservations.map((reservation) => reservation.offreId))];
  const offres = new Map(
    await Promise.all(ids.map(async (id) => {
      try {
        return [id, await catalogueRepository.lireOffre(id, signal)] as const;
      } catch {
        return [id, null] as const;
      }
    })),
  );
  return reservations.map((reservation) => ({
    reservation,
    offre: offres.get(reservation.offreId) ?? null,
  }));
}
