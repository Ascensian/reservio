import type { NextRequest } from "next/server";
import * as partenaires from "@/modules/partenaires";
import { repondre } from "../../../../_lib/http";
import { exigerPartenaire } from "../../../../_lib/session";

/** DELETE /api/partenaires/{id}/offres/{offreId} : deactivates the offer (actif = false), never deletes it. */
export async function DELETE(_req: NextRequest, ctx: RouteContext<"/server/api/partenaires/[id]/offres/[offreId]">) {
  return repondre(async () => {
    const { id, offreId } = await ctx.params;
    await exigerPartenaire(id);
    return partenaires.retirerOffre(id, offreId);
  });
}
