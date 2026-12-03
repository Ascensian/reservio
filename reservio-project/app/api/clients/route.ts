import * as clients from "@/modules/clients";
import { corpsJson, repondre, texte } from "../_lib/http";

/** POST /api/clients  { email, nom, telephone? } */
export async function POST(req: Request) {
  return repondre(async () => {
    const b = await corpsJson(req);
    return clients.inscrireClient({ email: texte(b, "email") ?? "", nom: texte(b, "nom") ?? "", telephone: texte(b, "telephone") });
  }, 201);
}
