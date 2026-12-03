import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import Reservations from "../../app/client/reservation/reservations";
import { lire } from "../../app/client/lib/api";
import { useSession } from "../../app/client/components/store";
import { euros } from "../../app/client/lib/format";

vi.mock("../../app/client/lib/api", async (importOriginal) => ({
  ...await importOriginal(),
  lire: vi.fn(),
}));
vi.mock("../../app/client/components/store", () => ({ useSession: vi.fn() }));

const reservation = {
  id: "resa-1", clientId: "client-1", offreId: "offre-1", dateDebut: "2030-01-03",
  dateFin: "2030-01-04", nuits: 1, montantTotal: 101.01, statut: "CONFIRMEE",
  expireLe: "2030-01-03T00:00:00Z", penaliteAnnulation: 0,
};
const offre = { id: "offre-1", type: "HEBERGEMENT", titre: "Séjour", ville: "Paris" };

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value() { this.setAttribute("open", ""); },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value() { this.removeAttribute("open"); },
  });
});

beforeEach(() => {
  useSession.mockReturnValue({ id: "client-1", role: "client" });
  lire.mockImplementation(async (path) => path.startsWith("/clients/") ? [reservation] : offre);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

test.each([
  ["2029-12-31T22:59:59Z", 0, 0],
  ["2029-12-31T23:00:00Z", 50, 50.51],
  ["2030-01-01T22:59:59Z", 50, 50.51],
  ["2030-01-01T23:00:00Z", 100, 101.01],
])("affiche les frais estimés à %s", async (date, taux, penalite) => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse(date));
  render(<Reservations />);
  fireEvent.click(await screen.findByRole("button", { name: "Annuler" }));
  const dialogue = screen.getByRole("dialog", { name: "Annuler cette réservation ?" });
  if (taux === 0) {
    expect(dialogue.textContent).toContain(`remboursé de ${euros(reservation.montantTotal)}`);
  } else {
    expect(dialogue.textContent).toContain(`${euros(penalite)} (${taux} %)`);
    expect(dialogue.textContent).toContain(`remboursé de ${euros(reservation.montantTotal - penalite)}`);
  }
  expect(within(dialogue).getByRole("button", { name: "Annuler la réservation" })).toBeTruthy();
});

test("une réservation non payée reste gratuite dans les dernières 24 heures", async () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2030-01-02T22:00:00Z"));
  lire.mockImplementation(async (path) => path.startsWith("/clients/")
    ? [{ ...reservation, statut: "EN_ATTENTE", expireLe: "2030-01-02T22:15:00Z" }]
    : offre);
  render(<Reservations />);
  fireEvent.click(await screen.findByRole("button", { name: "Annuler" }));
  expect(screen.getByText("Vous n’avez pas encore payé : l’annulation est gratuite.")).toBeTruthy();
});

test("l'estimation arrondit les pénalités au centime comme la base", async () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2030-01-01T22:00:00Z"));
  lire.mockImplementation(async (path) => path.startsWith("/clients/")
    ? [{ ...reservation, montantTotal: 2.01 }]
    : offre);
  render(<Reservations />);
  fireEvent.click(await screen.findByRole("button", { name: "Annuler" }));
  const dialogue = screen.getByRole("dialog", { name: "Annuler cette réservation ?" });
  expect(dialogue.textContent).toContain(`${euros(1.01)} (50 %)`);
  expect(dialogue.textContent).toContain(`remboursé de ${euros(1)}`);
});

test("l'annulation n'est plus proposée dès le début du séjour", async () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2030-01-02T23:00:00Z"));
  render(<Reservations />);
  expect(await screen.findByText("Séjour")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Annuler" })).toBeNull();
});
