import * as clients from "@/modules/clients";
import { creerAvecIdentifiant } from "@/modules/shared/auth";
import { corpsJson, repondre, texte } from "../_lib/http";

/** POST /api/clients  { email, motDePasse, nom, telephone? } : sign-up. Then log in with POST /api/connexion. */
export async function POST(req: Request) {
  return repondre(async () => {
    const b = await corpsJson(req);
    const email = texte(b, "email") ?? "";
    return creerAvecIdentifiant(email, texte(b, "motDePasse") ?? "", (authUserId) =>
      clients.inscrireClient({ authUserId, email, nom: texte(b, "nom") ?? "", telephone: texte(b, "telephone") }),
    );
  }, 201);
}
