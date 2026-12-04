import * as catalogue from "../../modules/catalogue";
import { repondre } from "../_lib/http";

export async function GET(request: Request) {
  return repondre(request, () => {
    const params = new URL(request.url).searchParams;
    return catalogue.rechercherOffres({
      ville: params.get("ville") || undefined,
      type: params.get("type") || undefined,
    });
  });
}
