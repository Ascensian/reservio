import * as partenaires from "@/modules/partenaires";
import { corpsJson, repondre, texte } from "../_lib/http";

/** GET /api/partenaires */
export async function GET() {
  return repondre(() => partenaires.listerPartenaires());
}

/** POST /api/partenaires  { raisonSociale, emailContact, iban? } */
export async function POST(req: Request) {
  return repondre(async () => {
    const b = await corpsJson(req);
    return partenaires.inscrirePartenaire({
      raisonSociale: texte(b, "raisonSociale") ?? "",
      emailContact: texte(b, "emailContact") ?? "",
      iban: texte(b, "iban"),
    });
  }, 201);
}
