import * as partenaires from "@/modules/partenaires";
import { ErreurMetier } from "@/modules/shared/kernel";
import { repondre } from "../_lib/http";

/** GET /api/partenaires */
export async function GET() {
  return repondre(async () => (await partenaires.listerPartenaires()).map(({ id, raisonSociale, emailContact }) => ({ id, raisonSociale, emailContact })));
}

/** POST /api/partenaires  { raisonSociale, emailContact, iban? } */
export async function POST() {
  return repondre(async () => {
    throw new ErreurMetier("INSCRIPTION_REQUISE", "Utilisez la page d'inscription.", 403);
  });
}
