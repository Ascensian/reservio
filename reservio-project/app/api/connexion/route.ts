import { ErreurMetier } from "@/modules/shared/kernel";
import { authClient, exigerOrigine, sessionPour } from "../_lib/auth";
import { corpsJson, repondre, texte } from "../_lib/http";

export async function POST(req: Request) {
  return repondre(async () => {
    exigerOrigine(req);
    const b = await corpsJson(req);
    const role = texte(b, "role");
    const email = texte(b, "email")?.trim() ?? "";
    const password = texte(b, "password") ?? "";
    if (role !== "client" && role !== "partenaire") {
      throw new ErreurMetier("PARAMETRE_INVALIDE", "Type de compte invalide.");
    }
    const auth = await authClient();
    const { data, error } = await auth.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.status === 400 || error.status === 401) {
        throw new ErreurMetier("IDENTIFIANTS_INVALIDES", "Email, mot de passe ou type de compte incorrect.", 401);
      }
      throw error;
    }
    const session = await sessionPour(data.user.id, role);
    if (!session) {
      const { error: signOutError } = await auth.auth.signOut({ scope: "local" });
      if (signOutError) throw signOutError;
      throw new ErreurMetier("IDENTIFIANTS_INVALIDES", "Email, mot de passe ou type de compte incorrect.", 401);
    }
    return session;
  });
}
