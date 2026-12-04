import type { NextRequest } from "next/server";
import * as notifications from "@/modules/notifications";
import { repondre } from "../../../_lib/http";
import { exigerClient } from "../../../_lib/session";

/** GET /api/clients/{id}/notifications : history of messages sent to the client. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/clients/[id]/notifications">) {
  return repondre(async () => {
    const { id } = await exigerClient((await ctx.params).id);
    return notifications.listerEnvois(id);
  });
}
