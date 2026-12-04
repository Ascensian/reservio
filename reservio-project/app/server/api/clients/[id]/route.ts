import type { NextRequest } from "next/server";
import * as clients from "@/modules/clients";
import { introuvable, repondre } from "../../_lib/http";
import { exigerClient } from "../../_lib/session";

/** GET /api/clients/{id} */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/clients/[id]">) {
  return repondre(async () => {
    const { id } = await exigerClient((await ctx.params).id);
    return (await clients.lireClient(id)) ?? introuvable("CLIENT_INTROUVABLE", "Client introuvable.");
  });
}
