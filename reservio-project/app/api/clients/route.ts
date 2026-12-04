import { ErreurMetier } from "@/modules/shared/kernel";
import { repondre } from "../_lib/http";

/** POST /api/clients  { email, nom, telephone? } */
export async function POST() {
  return repondre(async () => {
    throw new ErreurMetier("INSCRIPTION_REQUISE", "Utilisez la page d'inscription.", 403);
  });
}
