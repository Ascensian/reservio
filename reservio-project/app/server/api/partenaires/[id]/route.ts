import type { NextRequest } from "next/server";
import * as partenaires from "@/modules/partenaires";
import { introuvable, repondre } from "../../_lib/http";
import { exigerCompte } from "../../_lib/auth";

/** GET /api/partenaires/{id} */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/partenaires/[id]">) {
  return repondre(async () => {
    const { id } = await ctx.params;
    await exigerCompte("partenaire", id);
    return (await partenaires.lirePartenaire(id)) ?? introuvable("PARTENAIRE_INTROUVABLE", "Partenaire introuvable.");
  });
}
