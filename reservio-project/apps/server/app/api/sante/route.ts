import { diagnostiquerBase } from "@/modules/shared/db";
import { verifierSante as verifierSanteCatalogue } from "@/modules/catalogue";
import { repondre } from "../_lib/http";

/** GET /api/sante : checks Supabase and the Catalogue microservice. */
export async function GET() {
  return repondre(async () => {
    const base = await diagnostiquerBase();
    const catalogue = await verifierSanteCatalogue();
    return {
      ...base,
      ok: base.ok && catalogue,
      services: { catalogue: catalogue ? "OK" : "INDISPONIBLE" },
    };
  });
}
