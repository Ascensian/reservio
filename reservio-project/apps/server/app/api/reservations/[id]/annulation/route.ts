import type { NextRequest } from "next/server";
import * as reservation from "@/modules/reservation";
import { repondre } from "../../../_lib/http";
import { exigerOrigine, exigerReservation } from "../../../_lib/auth";

/** POST /api/reservations/{id}/annulation (no body). R4: penalties of 0 %, 50 % or 100 %. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/reservations/[id]/annulation">) {
  return repondre(async () => {
    exigerOrigine(req);
    const { id } = await ctx.params;
    await exigerReservation(id);
    return reservation.annulerReservation(id);
  });
}
