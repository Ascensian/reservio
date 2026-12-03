import type { NextRequest } from "next/server";
import * as catalogue from "@/modules/catalogue";
import { introuvable, repondre } from "../../_lib/http";

/** GET /api/offres/{id} */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/offres/[id]">) {
  return repondre(async () => {
    const { id } = await ctx.params;
    return (await catalogue.lireOffre(id)) ?? introuvable("OFFRE_INTROUVABLE", "Offre introuvable.");
  });
}
