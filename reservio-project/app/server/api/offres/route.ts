import type { NextRequest } from "next/server";
import * as catalogue from "@/modules/catalogue";
import { repondre } from "../_lib/http";

/**
 * GET /api/offres?q=&ville=&type=&prixMin=&prixMax=&dateDebut=&dateFin= : active offers.
 * services/catalogue answers the same request when the API Gateway runs.
 */
export async function GET(req: NextRequest) {
  return repondre(() => catalogue.rechercherOffres(Object.fromEntries(req.nextUrl.searchParams)));
}
