import type { NextRequest } from "next/server";
import * as reservation from "@/modules/reservation";
import { repondre } from "../../_lib/http";

/** GET /api/reservations/{id} */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/reservations/[id]">) {
  return repondre(async () => reservation.lireReservation((await ctx.params).id));
}
