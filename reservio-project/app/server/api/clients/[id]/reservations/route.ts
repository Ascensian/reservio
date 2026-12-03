import type { NextRequest } from "next/server";
import * as reservation from "@/modules/reservation";
import { repondre } from "../../../_lib/http";

/** GET /api/clients/{id}/reservations */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/clients/[id]/reservations">) {
  return repondre(async () => reservation.listerReservationsClient((await ctx.params).id));
}
