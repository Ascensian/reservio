import type { NextRequest } from "next/server";
import * as paiement from "@/modules/paiement";
import { repondre } from "../../../_lib/http";

/** GET /api/partenaires/{id}/reversements : planned and paid payouts (R5). */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/partenaires/[id]/reversements">) {
  return repondre(async () => paiement.listerReversements((await ctx.params).id));
}
