import type { NextRequest } from "next/server";
import * as reservation from "@/modules/reservation";
import { repondre } from "../../../_lib/http";
import { exigerCompte } from "../../../_lib/auth";

/** GET /api/clients/{id}/reservations */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/clients/[id]/reservations">) {
  return repondre(async () => {
    const { id } = await ctx.params;
    await exigerCompte("client", id);
    return reservation.listerReservationsClient(id);
  });
}
