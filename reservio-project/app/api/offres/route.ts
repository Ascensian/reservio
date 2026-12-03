import type { NextRequest } from "next/server";
import * as catalogue from "@/modules/catalogue";
import { repondre } from "../_lib/http";

/** GET /api/offres?ville=Saint&type=HEBERGEMENT : active offers. */
export async function GET(req: NextRequest) {
  return repondre(() => {
    const p = req.nextUrl.searchParams;
    return catalogue.rechercherOffres({
      ville: p.get("ville") || undefined,
      type: (p.get("type") || undefined) as catalogue.TypeOffre | undefined,
    });
  });
}
