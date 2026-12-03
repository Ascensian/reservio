import * as clients from "@/modules/clients";
import * as partenaires from "@/modules/partenaires";
import { ErreurMetier } from "@/modules/shared/kernel";
import { corpsJson, introuvable, repondre, texte } from "../_lib/http";

/**
 * POST /api/connexion  { role: "client" | "partenaire", email }
 * DEMO ONLY: finds an account by email, with no password. This is not authentication.
 */
export async function POST(req: Request) {
  return repondre(async () => {
    const b = await corpsJson(req);
    const role = texte(b, "role");
    const email = texte(b, "email")?.trim();
    if (!email) throw new ErreurMetier("PARAMETRE_INVALIDE", "L'email est obligatoire.");

    if (role === "client") {
      const c = await clients.trouverClientParEmail(email);
      if (c) return { role, id: c.id, nom: c.nom, email: c.email };
    } else if (role === "partenaire") {
      const p = await partenaires.trouverPartenaireParEmail(email);
      if (p) return { role, id: p.id, nom: p.raisonSociale, email: p.emailContact };
    } else {
      throw new ErreurMetier("PARAMETRE_INVALIDE", "role doit valoir client ou partenaire.");
    }
    return introuvable("COMPTE_INTROUVABLE", "Aucun compte avec cet email.");
  });
}
