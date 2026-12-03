import type { NextRequest } from "next/server";
import * as notifications from "@/modules/notifications";
import { repondre } from "../../../_lib/http";
import { exigerCompte } from "../../../_lib/auth";

/** GET /api/clients/{id}/notifications : history of messages sent to the client. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/clients/[id]/notifications">) {
  return repondre(async () => {
    const { id } = await ctx.params;
    await exigerCompte("client", id);
    return notifications.listerEnvois(id);
  });
}
