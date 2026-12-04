import { timingSafeEqual } from "node:crypto";
import { ErreurCatalogue } from "../../modules/catalogue";

export function verifierService(request: Request) {
  const attendu = process.env.CATALOGUE_SERVICE_TOKEN;
  if (!attendu) throw new Error("CATALOGUE_SERVICE_TOKEN est requis pour le service Catalogue.");

  const recu = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const attenduBytes = Buffer.from(attendu);
  const recuBytes = Buffer.from(recu);
  if (attenduBytes.length !== recuBytes.length || !timingSafeEqual(attenduBytes, recuBytes)) {
    throw new ErreurCatalogue("NON_AUTORISE", "Authentification interservices requise.", 401);
  }
}
