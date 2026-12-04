import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import DateModal from "../../apps/client/app/client/components/dateModal";
import { ApiErreur } from "../../apps/client/app/client/models/apiError";
import { creerReservation } from "../../apps/client/app/client/services/reservationService";

vi.mock("../../apps/client/app/client/services/reservationService", () => ({
  creerReservation: vi.fn(),
}));

const offre = {
  id: "offre-1", partenaireId: "partenaire-1", type: "HEBERGEMENT", titre: "Séjour",
  ville: "Paris", prix: 100, actif: true, misAJourLe: "2099-01-01",
};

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

beforeEach(() => creerReservation.mockReset());
afterEach(cleanup);

test("un séjour exige de 1 à 30 nuits et envoie les dates choisies", async () => {
  creerReservation.mockResolvedValue({});
  const onReserve = vi.fn();
  render(<DateModal offre={offre} clientId="client-1" onFermer={vi.fn()} onReserve={onReserve} />);
  const arriver = screen.getByLabelText("Arrivée");
  const depart = screen.getByLabelText("Départ");
  const reserver = screen.getByRole("button", { name: "Réserver" });
  expect(reserver.disabled).toBe(true);

  fireEvent.change(arriver, { target: { value: "2099-01-01" } });
  fireEvent.change(depart, { target: { value: "2099-02-01" } });
  expect(reserver.disabled).toBe(true);
  fireEvent.change(depart, { target: { value: "2099-01-31" } });
  expect(reserver.disabled).toBe(false);
  expect(screen.getByText(/30 nuits/)).toBeTruthy();
  expect(screen.getByText(/3.000,00/)).toBeTruthy();
  fireEvent.click(reserver);
  expect(creerReservation).toHaveBeenCalledWith({
    clientId: "client-1", offreId: "offre-1", dateDebut: "2099-01-01", dateFin: "2099-01-31",
  });
  await waitFor(() => expect(onReserve).toHaveBeenCalledOnce());
});

test("le départ est décalé si l'arrivée devient postérieure", () => {
  render(<DateModal offre={offre} clientId="client-1" onFermer={vi.fn()} onReserve={vi.fn()} />);
  const arriver = screen.getByLabelText("Arrivée");
  const depart = screen.getByLabelText("Départ");
  fireEvent.change(arriver, { target: { value: "2099-01-01" } });
  fireEvent.change(depart, { target: { value: "2099-01-03" } });
  fireEvent.change(arriver, { target: { value: "2099-01-04" } });
  expect(depart.value).toBe("2099-01-05");
  expect(screen.getByText(/1 nuit/)).toBeTruthy();
});

test("une activité n'envoie pas de date de fin et permet de réessayer après une erreur", async () => {
  creerReservation.mockRejectedValueOnce(new ApiErreur("DATES_INDISPONIBLES", "Date indisponible.", 409)).mockResolvedValueOnce({});
  const onReserve = vi.fn();
  render(<DateModal offre={{ ...offre, type: "ACTIVITE" }} clientId="client-1" onFermer={vi.fn()} onReserve={onReserve} />);
  expect(screen.queryByLabelText("Départ")).toBeNull();
  fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2099-01-01" } });
  fireEvent.click(screen.getByRole("button", { name: "Réserver" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Date indisponible.");
  expect(onReserve).not.toHaveBeenCalled();
  expect(creerReservation).toHaveBeenCalledWith({
    clientId: "client-1", offreId: "offre-1", dateDebut: "2099-01-01",
  });
  fireEvent.click(screen.getByRole("button", { name: "Réserver" }));
  await waitFor(() => expect(onReserve).toHaveBeenCalledOnce());
  expect(creerReservation).toHaveBeenCalledTimes(2);
});
