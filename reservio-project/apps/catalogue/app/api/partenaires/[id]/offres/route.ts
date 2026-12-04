import * as catalogue from "../../../../modules/catalogue";
import { corpsJson, repondre } from "../../../_lib/http";

type Contexte = { params: Promise<{ id: string }> };

export async function GET(request: Request, contexte: Contexte) {
  return repondre(request, async () => {
    const { id } = await contexte.params;
    return catalogue.listerOffresDuPartenaire(id);
  });
}

export async function POST(request: Request, contexte: Contexte) {
  return repondre(request, async () => {
    const { id } = await contexte.params;
    const body = await corpsJson(request);
    return catalogue.publierOffre({
      partenaireId: id,
      type: typeof body.type === "string" ? body.type : "",
      titre: typeof body.titre === "string" ? body.titre : "",
      ville: typeof body.ville === "string" ? body.ville : "",
      prix: typeof body.prix === "number" ? body.prix : Number.NaN,
    });
  }, 201);
}
