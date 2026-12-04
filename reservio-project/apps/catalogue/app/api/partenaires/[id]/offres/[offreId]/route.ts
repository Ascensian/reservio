import * as catalogue from "../../../../../modules/catalogue";
import { repondre } from "../../../../_lib/http";

type Contexte = { params: Promise<{ id: string; offreId: string }> };

export async function DELETE(request: Request, contexte: Contexte) {
  return repondre(request, async () => {
    const { id, offreId } = await contexte.params;
    return catalogue.desactiverOffre(offreId, id);
  });
}
