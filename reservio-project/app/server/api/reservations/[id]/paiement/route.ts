import type { NextRequest } from "next/server";
import * as reservation from "@/modules/reservation";
import { repondre } from "../../../_lib/http";
import { exigerOrigine, exigerReservation } from "../../../_lib/auth";

/**
 * POST /api/reservations/{id}/paiement  (no body)
 * Step 2: 200 { reservation, paiement: { statut: "SUCCES", transactionId } } when paid,
 *         402 { reservation, paiement: { statut: "ECHEC", motif } } when refused (retry allowed until expireLe).
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/server/api/reservations/[id]/paiement">) {
  const { id } = await ctx.params;
  let refuse = false;
  const res = await repondre(async () => {
    exigerOrigine(req);
    await exigerReservation(id);
    const r = await reservation.payerReservation(id);
    refuse = r.paiement.statut === "ECHEC";
    return r;
  });
  return refuse ? new Response(res.body, { status: 402, headers: res.headers }) : res;
}
