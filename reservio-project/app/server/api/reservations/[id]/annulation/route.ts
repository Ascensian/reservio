import type { NextRequest } from "next/server";
import * as reservation from "@/modules/reservation";
import { repondre } from "../../../_lib/http";
import { exigerReservation } from "../../../_lib/session";

/** POST /api/reservations/{id}/annulation  (no body). R4: penalty 0 % more than 48h ahead, 50 % within 48h. */
export async function POST(_req: NextRequest, ctx: RouteContext<"/server/api/reservations/[id]/annulation">) {
  return repondre(async () => {
    const { id } = await exigerReservation((await ctx.params).id);
    return reservation.annulerReservation(id);
  });
}
