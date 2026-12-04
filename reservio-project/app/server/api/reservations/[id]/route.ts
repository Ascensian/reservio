import type { NextRequest } from "next/server";
import { repondre } from "../../_lib/http";
import { exigerReservation } from "../../_lib/session";

/** GET /api/reservations/{id} */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/reservations/[id]">) {
  return repondre(async () => exigerReservation((await ctx.params).id));
}
