/** Controller du microservice NOTIFICATIONS. */
import type { FastifyInstance } from "fastify";
import { exigerRole } from "../../../shared/http.ts";
import { envoisRepo } from "./repository.ts";

export function routes(app: FastifyInstance) {
  app.get(
    "/notifications/mes-messages",
    { schema: { tags: ["Notifications"], summary: "Historique de mes messages (client)" } },
    async (req) => envoisRepo.parDestinataire(exigerRole(req, "client").id),
  );

  app.get(
    "/admin/notifications",
    { schema: { tags: ["Administration"], summary: "Journal de tous les envois (admin)" } },
    async (req) => {
      exigerRole(req, "admin");
      return envoisRepo.lister();
    },
  );
}
