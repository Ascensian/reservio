import type { NextRequest } from "next/server";
import * as partenaires from "@/modules/partenaires";
import { introuvable, repondre } from "../../_lib/http";
import { exigerPartenaire } from "../../_lib/session";

/** GET /api/partenaires/{id} */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/partenaires/[id]">) {
  return repondre(async () => {
    const { id } = await exigerPartenaire((await ctx.params).id);
    return (await partenaires.lirePartenaire(id)) ?? introuvable("PARTENAIRE_INTROUVABLE", "Partenaire introuvable.");
  });
}
