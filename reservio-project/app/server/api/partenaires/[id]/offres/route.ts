import type { NextRequest } from "next/server";
import * as partenaires from "@/modules/partenaires";
import { corpsJson, repondre, texte } from "../../../_lib/http";
import { exigerPartenaire } from "../../../_lib/session";

/** GET /api/partenaires/{id}/offres : all the partner's offers, including deactivated ones. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/server/api/partenaires/[id]/offres">) {
  return repondre(async () => {
    const { id } = await exigerPartenaire((await ctx.params).id);
    return partenaires.listerOffres(id);
  });
}

/** POST /api/partenaires/{id}/offres  { type: "HEBERGEMENT"|"ACTIVITE", titre, ville, prix } */
export async function POST(req: NextRequest, ctx: RouteContext<"/server/api/partenaires/[id]/offres">) {
  return repondre(async () => {
    const { id } = await exigerPartenaire((await ctx.params).id);
    const b = await corpsJson(req);
    return partenaires.publierOffre(id, {
      type: texte(b, "type") as partenaires.TypeOffre,
      titre: texte(b, "titre") ?? "",
      ville: texte(b, "ville") ?? "",
      prix: b.prix as number,
    });
  }, 201);
}
