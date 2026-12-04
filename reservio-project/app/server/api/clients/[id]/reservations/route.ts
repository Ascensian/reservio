import type { NextRequest } from "next/server";
import * as reservation from "@/modules/reservation";
import { repondre } from "../../../_lib/http";
import { exigerClient } from "../../../_lib/session";

/** GET /api/clients/{id}/reservations */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/clients/[id]/reservations">) {
  return repondre(async () => {
    const { id } = await exigerClient((await ctx.params).id);
    return reservation.listerReservationsClient(id);
  });
}
