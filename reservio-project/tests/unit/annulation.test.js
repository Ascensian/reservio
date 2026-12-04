import { expect, test, vi } from "vitest";
import { debutSejour } from "../../apps/client/app/client/lib/format";
import { creerPaiementAdapter } from "../../apps/server/app/modules/paiement";
import { reversementsRepo, transactionsRepo } from "../../apps/server/app/modules/paiement/internal";

vi.mock("../../apps/server/app/modules/paiement/internal", () => ({
  transactionsRepo: { parReservation: vi.fn(), maj: vi.fn() },
  reversementsRepo: { parReservation: vi.fn(), maj: vi.fn(), supprimer: vi.fn() },
}));

test.each([
  ["2026-03-29", "2026-03-28T23:00:00Z"],
  ["2026-10-25", "2026-10-24T22:00:00Z"],
])("le début du %s correspond à minuit à Paris, même lors d'un changement d'heure", (date, attendu) => {
  expect(debutSejour(date)).toBe(Date.parse(attendu));
});

test("une pénalité de 100 % ne déclenche aucun remboursement et maintient le reversement", async () => {
  vi.clearAllMocks();
  transactionsRepo.parReservation.mockResolvedValue({ id: "tx-1", statut: "SUCCES", reference_externe_psp: "ref" });
  reversementsRepo.parReservation.mockResolvedValue({
    id: "rev-1", statut: "PLANIFIE", montant_brut: 100, commission_retenue: 15,
  });
  const psp = { nom: "test", capturer: vi.fn(), rembourser: vi.fn() };

  expect(await creerPaiementAdapter(psp).annuler({
    reservationId: "resa-1", montantRembourse: 0, penalite: 100,
  })).toBe(true);
  expect(psp.rembourser).not.toHaveBeenCalled();
  expect(transactionsRepo.maj).toHaveBeenCalledWith("tx-1", { statut: "REMBOURSE" });
  expect(reversementsRepo.maj).toHaveBeenCalledWith("rev-1", {
    montant_brut: 100, commission_retenue: 15, montant_net_partenaire: 85,
  });
  expect(reversementsRepo.supprimer).not.toHaveBeenCalled();
});
