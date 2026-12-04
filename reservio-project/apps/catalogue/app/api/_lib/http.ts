import { connection } from "next/server";
import { ErreurCatalogue } from "../../modules/catalogue";
import { verifierService } from "./auth";

export async function repondre(
  request: Request,
  action: () => Promise<unknown>,
  status = 200,
): Promise<Response> {
  await connection();
  try {
    verifierService(request);
    return Response.json(await action(), { status });
  } catch (error) {
    if (error instanceof ErreurCatalogue) {
      return Response.json({ erreur: { code: error.code, message: error.message } }, { status: error.status });
    }
    console.error("[catalogue]", error);
    return Response.json(
      { erreur: { code: "ERREUR_INTERNE", message: "Erreur interne du service Catalogue." } },
      { status: 500 },
    );
  }
}

export async function corpsJson(request: Request): Promise<Record<string, unknown>> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    value = null;
  }
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  throw new ErreurCatalogue("JSON_INVALIDE", "Le corps doit être un objet JSON.");
}
