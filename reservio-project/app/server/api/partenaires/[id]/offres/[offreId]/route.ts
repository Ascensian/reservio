import type { NextRequest } from "next/server";
import * as partenaires from "@/modules/partenaires";
import { repondre } from "../../../../_lib/http";
import { exigerCompte, exigerOrigine } from "../../../../_lib/auth";

/** DELETE /api/partenaires/{id}/offres/{offreId} : deactivates the offer (actif = false), never deletes it. */
export async function DELETE(req: NextRequest, ctx: RouteContext<"/server/api/partenaires/[id]/offres/[offreId]">) {
  return repondre(async () => {
    const { id, offreId } = await ctx.params;
    exigerOrigine(req);
    await exigerCompte("partenaire", id);
    return partenaires.retirerOffre(id, offreId);
  });
}
