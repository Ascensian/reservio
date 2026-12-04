/** Controller du microservice PAIEMENT. */
import type { FastifyInstance } from "fastify";
import { exigerRole, S } from "../../../shared/http.ts";
import { ErreurMetier } from "../../../shared/kernel.ts";
import { payer, rembourser } from "./domaine.ts";
import { reversementsRepo, transactionsRepo, versTransaction } from "./repository.ts";

export function routes(app: FastifyInstance) {
  app.get(
    "/paiements/reversements",
    { schema: { tags: ["Paiements"], summary: "Mes reversements, R5 (partenaire)" } },
    async (req) => reversementsRepo.parPartenaire(exigerRole(req, "partenaire").id),
  );

  // ----- Appels internes : Réservation -> Paiement (réseau privé uniquement) -----
  app.post<{ Body: { reservationId: string; montant: number } }>(
    "/internal/paiements",
    {
      schema: {
        hide: true,
        body: {
          type: "object",
          required: ["reservationId", "montant"],
          properties: { reservationId: S.uuid, montant: { type: "number", minimum: 0 } },
        },
      },
    },
    async (req) => payer(req.body.reservationId, req.body.montant),
  );

  app.post<{ Body: { reservationId: string; montantRembourse: number; penalite: number } }>(
    "/internal/remboursements",
    {
      schema: {
        hide: true,
        body: {
          type: "object",
          required: ["reservationId", "montantRembourse", "penalite"],
          properties: { reservationId: S.uuid, montantRembourse: { type: "number", minimum: 0 }, penalite: { type: "number", minimum: 0 } },
        },
      },
    },
    async (req) => ({ etaitPayee: await rembourser(req.body.reservationId, req.body.montantRembourse, req.body.penalite) }),
  );

  // ----- Administration -----
  app.get("/admin/transactions", { schema: { tags: ["Administration"], summary: "Toutes les transactions (admin)" } }, async (req) => {
    exigerRole(req, "admin");
    return (await transactionsRepo.lister()).map(versTransaction);
  });

  app.get("/admin/reversements", { schema: { tags: ["Administration"], summary: "Tous les reversements partenaires (admin)" } }, async (req) => {
    exigerRole(req, "admin");
    return reversementsRepo.lister();
  });

  app.post<{ Params: { id: string } }>(
    "/admin/reversements/:id/virement",
    { schema: { tags: ["Administration"], summary: "Marquer un reversement comme viré (admin)", params: S.paramId } },
    async (req) => {
      exigerRole(req, "admin");
      const r = await reversementsRepo.marquerVerse(req.params.id);
      if (!r) throw new ErreurMetier("REVERSEMENT_NON_PLANIFIE", "Reversement introuvable ou déjà versé.", 409);
      return r;
    },
  );
}
