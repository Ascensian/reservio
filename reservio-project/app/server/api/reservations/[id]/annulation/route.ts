import type { NextRequest } from "next/server";
import * as reservation from "@/modules/reservation";
import { repondre } from "../../../_lib/http";
import { exigerOrigine, exigerReservation } from "../../../_lib/auth";

/** POST /api/reservations/{id}/annulation  (no body). R4: penalty 0 % more than 48h ahead, 50 % within 48h. */
export async function POST(req: NextRequest, ctx: RouteContext<"/server/api/reservations/[id]/annulation">) {
  return repondre(async () => {
    exigerOrigine(req);
    const { id } = await ctx.params;
    await exigerReservation(id);
    return reservation.annulerReservation(id);
  });
}
