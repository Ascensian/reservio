/** Microservice PARTENAIRES : comptes hébergeurs / prestataires, taux de commission (R5). */
import { fileURLToPath } from "node:url";
import { baseOk, migrer, pool } from "../../../shared/db.ts";
import { creerService, demarrer, sante } from "../../../shared/http.ts";
import { routes } from "./controller.ts";

const app = await creerService({
  nom: "partenaires",
  titre: "Réservio · Partenaires",
  description: "Inscription des partenaires (Keycloak + profil), commission R5. Base dédiée : partenaires_db.",
});

await migrer(fileURLToPath(new URL("../sql", import.meta.url)));
sante(app, "partenaires", { base: baseOk });
routes(app);
await demarrer(app, () => pool.end());
