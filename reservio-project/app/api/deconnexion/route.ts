import { authClient, exigerOrigine } from "../_lib/auth";
import { repondre } from "../_lib/http";

export async function POST(req: Request) {
  return repondre(async () => {
    exigerOrigine(req);
    const auth = await authClient();
    const { error } = await auth.auth.signOut({ scope: "local" });
    if (error && error.name !== "AuthSessionMissingError") throw error;
    return { ok: true };
  });
}
