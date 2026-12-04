import { fermerSession, ouvrirSession } from "@/modules/shared/auth";
import { ErreurMetier } from "@/modules/shared/kernel";
import { corpsJson, repondre, texte } from "../_lib/http";
import { lireSession, sessionDe } from "../_lib/session";

/** GET /api/connexion : the current session { role, id, nom, email }, or null. */
export async function GET() {
  return repondre(() => lireSession());
}

/** POST /api/connexion  { email, motDePasse } : opens the session (httpOnly cookies). */
export async function POST(req: Request) {
  return repondre(async () => {
    const b = await corpsJson(req);
    const email = texte(b, "email");
    const motDePasse = texte(b, "motDePasse");
    if (!email?.trim() || !motDePasse)
      throw new ErreurMetier("PARAMETRE_INVALIDE", "L'email et le mot de passe sont obligatoires.");

    const session = await sessionDe(await ouvrirSession(email, motDePasse));
    if (session) return session;
    await fermerSession();
    throw new ErreurMetier("COMPTE_INTROUVABLE", "Aucun compte Réservio n'est lié à cet identifiant.", 403);
  });
}

/** DELETE /api/connexion : logs out. */
export async function DELETE() {
  return repondre(async () => {
    await fermerSession();
    return null;
  });
}
