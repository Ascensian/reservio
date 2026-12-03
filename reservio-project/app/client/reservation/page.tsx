import type { Metadata } from "next";
import Reservations from "@/app/client/reservation/reservations";

export const metadata: Metadata = { title: "Mes réservations" };

export default function Page() {
  return <Reservations />;
}
