import type { NextRequest } from "next/server";
import * as reservation from "@/modules/reservation";
import { repondre } from "../../../_lib/http";
import { exigerReservation } from "../../../_lib/session";

/**
 * POST /api/reservations/{id}/paiement  (no body)
 * Step 2: 200 { reservation, paiement: { statut: "SUCCES", transactionId } } when paid,
 *         402 { reservation, paiement: { statut: "ECHEC", motif } } when refused (retry allowed until expireLe).
 */
export async function POST(_req: NextRequest, ctx: RouteContext<"/server/api/reservations/[id]/paiement">) {
  let refuse = false;
  const res = await repondre(async () => {
    const { id } = await exigerReservation((await ctx.params).id);
    const r = await reservation.payerReservation(id);
    refuse = r.paiement.statut === "ECHEC";
    return r;
  });
  return refuse ? new Response(res.body, { status: 402, headers: res.headers }) : res;
}
