import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import SearchBar from "../../apps/client/app/client/components/searchBar";
import { Dialogue, Reserve } from "../../apps/client/app/client/components/ui";
import { useSession } from "../../apps/client/app/client/controllers/sessionController";

vi.mock("../../apps/client/app/client/controllers/sessionController", () => ({ useSession: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test("la recherche et le choix de type transmettent les nouvelles valeurs", () => {
  const onRecherche = vi.fn();
  const onType = vi.fn();
  const { rerender } = render(
    <SearchBar recherche="" type="TOUT" onRecherche={onRecherche} onType={onType} />,
  );

  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Paris" } });
  fireEvent.click(screen.getByRole("button", { name: "Séjours" }));
  expect(onRecherche).toHaveBeenCalledWith("Paris");
  expect(onType).toHaveBeenCalledWith("HEBERGEMENT");

  rerender(<SearchBar recherche="Paris" type="HEBERGEMENT" onRecherche={onRecherche} onType={onType} />);
  const group = screen.getByRole("group", { name: "Type d’offre" });
  expect(within(group).getByRole("button", { name: "Séjours" }).getAttribute("aria-pressed")).toBe("true");
  expect(within(group).getByRole("button", { name: "Tout" }).getAttribute("aria-pressed")).toBe("false");
});

test("la zone réservée attend la session et refuse un rôle différent", () => {
  const contenu = vi.fn((session) => <p>Bonjour {session.nom}</p>);
  useSession.mockReturnValue(undefined);
  const { rerender } = render(<Reserve role="client">{contenu}</Reserve>);
  expect(screen.getByRole("status")).toBeTruthy();
  expect(contenu).not.toHaveBeenCalled();

  useSession.mockReturnValue({ role: "partenaire", nom: "Partenaire" });
  rerender(<Reserve role="client">{contenu}</Reserve>);
  expect(screen.getByText("Connectez-vous avec un compte client")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Aller à la connexion" }).getAttribute("href")).toBe("/client/connexion");
  expect(contenu).not.toHaveBeenCalled();

  useSession.mockReturnValue({ role: "client", nom: "Alice" });
  rerender(<Reserve role="client">{contenu}</Reserve>);
  expect(screen.getByText("Bonjour Alice")).toBeTruthy();
});

test("le dialogue se ferme par son bouton, Échap ou le fond, pas par son contenu", () => {
  const showModal = vi.fn();
  const close = vi.fn();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: showModal });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: close });
  const onFermer = vi.fn();
  const { unmount } = render(<Dialogue titre="Réservation" onFermer={onFermer}><p>Contenu</p></Dialogue>);
  const dialogue = screen.getByRole("dialog", { hidden: true });

  expect(showModal).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText("Contenu"));
  expect(onFermer).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Fermer", hidden: true }));
  fireEvent(dialogue, new Event("cancel", { bubbles: true, cancelable: true }));
  fireEvent.click(dialogue);
  expect(onFermer).toHaveBeenCalledTimes(3);
  unmount();
  expect(close).toHaveBeenCalledOnce();
});
