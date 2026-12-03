import * as clients from "@/modules/clients";
import * as reservation from "@/modules/reservation";
import { corpsJson, introuvable, repondre, texte } from "../_lib/http";

/**
 * POST /api/reservations  { clientId, offreId, dateDebut: "YYYY-MM-DD", dateFin?: "YYYY-MM-DD" }
 * Step 1: creates an EN_ATTENTE booking. Pay it before `expireLe` (15 minutes).
 */
export async function POST(req: Request) {
  return repondre(async () => {
    const b = await corpsJson(req);
    const clientId = texte(b, "clientId") ?? "";
    // Clients isn't linked to Réservation in the logical view: the API layer checks the client.
    if (!(await clients.lireClient(clientId))) introuvable("CLIENT_INTROUVABLE", "Client introuvable.");
    return reservation.creerReservation({
      clientId,
      offreId: texte(b, "offreId") ?? "",
      dateDebut: texte(b, "dateDebut") ?? "",
      dateFin: texte(b, "dateFin"),
    });
  }, 201);
}
