/** Microservice CATALOGUE : offres d'hébergement et d'activités (lecture intensive). */
import { fileURLToPath } from "node:url";
import { baseOk, migrer, pool } from "../../../shared/db.ts";
import { creerService, demarrer, sante } from "../../../shared/http.ts";
import { routes } from "./controller.ts";

const app = await creerService({
  nom: "catalogue",
  titre: "Réservio · Catalogue",
  description: "Recherche et publication des offres. Base dédiée : catalogue_db.",
});

await migrer(fileURLToPath(new URL("../sql", import.meta.url)));
sante(app, "catalogue", { base: baseOk });
routes(app);
await demarrer(app, () => pool.end());
