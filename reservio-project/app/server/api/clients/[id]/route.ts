import type { NextRequest } from "next/server";
import * as clients from "@/modules/clients";
import { introuvable, repondre } from "../../_lib/http";
import { exigerCompte } from "../../_lib/auth";

/** GET /api/clients/{id} */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/clients/[id]">) {
  return repondre(async () => {
    const { id } = await ctx.params;
    await exigerCompte("client", id);
    return (await clients.lireClient(id)) ?? introuvable("CLIENT_INTROUVABLE", "Client introuvable.");
  });
}
