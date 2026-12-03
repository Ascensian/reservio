import type { NextRequest } from "next/server";
import * as paiement from "@/modules/paiement";
import { repondre } from "../../../_lib/http";
import { exigerCompte } from "../../../_lib/auth";

/** GET /api/partenaires/{id}/reversements : planned and paid payouts (R5). */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/partenaires/[id]/reversements">) {
  return repondre(async () => {
    const { id } = await ctx.params;
    await exigerCompte("partenaire", id);
    return paiement.listerReversements(id);
  });
}
