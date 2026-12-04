import * as reservation from "@/modules/reservation";
import { corpsJson, repondre, texte } from "../_lib/http";
import { exigerClient } from "../_lib/session";

/**
 * POST /api/reservations  { offreId, dateDebut: "YYYY-MM-DD", dateFin?: "YYYY-MM-DD" }
 * Step 1: creates an EN_ATTENTE booking for the logged-in client. Pay it before `expireLe` (15 minutes).
 */
export async function POST(req: Request) {
  return repondre(async () => {
    // Clients isn't linked to Réservation in the logical view: the API layer identifies the client.
    const { id: clientId } = await exigerClient();
    const b = await corpsJson(req);
    return reservation.creerReservation({
      clientId,
      offreId: texte(b, "offreId") ?? "",
      dateDebut: texte(b, "dateDebut") ?? "",
      dateFin: texte(b, "dateFin"),
    });
  }, 201);
}
