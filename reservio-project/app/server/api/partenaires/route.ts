import * as partenaires from "@/modules/partenaires";
import { creerAvecIdentifiant } from "@/modules/shared/auth";
import { corpsJson, repondre, texte } from "../_lib/http";

/** GET /api/partenaires : public list, without IBAN or commission. */
export async function GET() {
  return repondre(() => partenaires.listerPartenaires());
}

/** POST /api/partenaires  { raisonSociale, emailContact, motDePasse, iban? } : sign-up. Then log in with POST /api/connexion. */
export async function POST(req: Request) {
  return repondre(async () => {
    const b = await corpsJson(req);
    const emailContact = texte(b, "emailContact") ?? "";
    return creerAvecIdentifiant(emailContact, texte(b, "motDePasse") ?? "", (authUserId) =>
      partenaires.inscrirePartenaire({
        authUserId,
        raisonSociale: texte(b, "raisonSociale") ?? "",
        emailContact,
        iban: texte(b, "iban"),
      }),
    );
  }, 201);
}
