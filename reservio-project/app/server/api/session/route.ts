import { sessionPour, utilisateur } from "../_lib/auth";
import { repondre } from "../_lib/http";
import { ErreurMetier } from "@/modules/shared/kernel";

export async function GET() {
  return repondre(async () => {
    const user = await utilisateur();
    if (!user) return null;
    const session = await sessionPour(user.id, "client") ?? await sessionPour(user.id, "partenaire");
    if (!session) throw new ErreurMetier("PROFIL_NON_CREE", "Aucun profil n'est associé à ce compte. Contactez un administrateur.", 403);
    return session;
  });
}
