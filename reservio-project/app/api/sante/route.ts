import { diagnostiquerBase } from "@/modules/shared/db";
import { repondre } from "../_lib/http";

/** GET /api/sante : health check (env vars + access to each module's schema). */
export async function GET() {
  return repondre(() => diagnostiquerBase());
}
