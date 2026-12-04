import * as catalogue from "../../../modules/catalogue";
import { ErreurCatalogue } from "../../../modules/catalogue";
import { repondre } from "../../_lib/http";

type Contexte = { params: Promise<{ id: string }> };

export async function GET(request: Request, contexte: Contexte) {
  return repondre(request, async () => {
    const { id } = await contexte.params;
    const offre = await catalogue.lireOffre(id);
    if (!offre) throw new ErreurCatalogue("OFFRE_INTROUVABLE", "Offre introuvable.", 404);
    return offre;
  });
}
