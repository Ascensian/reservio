import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import LoginScreen from "../../app/client/components/loginScreen";
import NavBar from "../../app/client/components/navBar";
import { ApiErreur, envoyer } from "../../app/client/lib/api";
import { fermerSession, ouvrirSession, useSession, useSessionErreur } from "../../app/client/components/store";
import { usePathname, useRouter } from "next/navigation";

vi.mock("../../app/client/lib/api", async (importOriginal) => ({
  ...await importOriginal(),
  envoyer: vi.fn(),
}));
vi.mock("../../app/client/components/store", () => ({
  ouvrirSession: vi.fn(),
  fermerSession: vi.fn(),
  useSession: vi.fn(),
  useSessionErreur: vi.fn(),
}));
vi.mock("next/navigation", () => ({ usePathname: vi.fn(), useRouter: vi.fn() }));

const push = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  envoyer.mockReset();
  fermerSession.mockReset();
  useSession.mockReturnValue(null);
  useSessionErreur.mockReturnValue(null);
  usePathname.mockReturnValue("/");
  useRouter.mockReturnValue({ push });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("la connexion transmet les identifiants, empêche une double soumission et ouvre la session", async () => {
  let terminer;
  envoyer.mockReturnValue(new Promise((resolve) => { terminer = resolve; }));
  const session = { role: "client", id: "client-1", nom: "Alice", email: "alice@example.test" };
  render(<LoginScreen />);

  fireEvent.change(screen.getByLabelText("Email"), { target: { value: session.email } });
  fireEvent.change(screen.getByLabelText("Mot de passe"), { target: { value: "motdepasse" } });
  fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));
  expect(envoyer).toHaveBeenCalledWith("/connexion", { role: "client", email: session.email, password: "motdepasse" });
  expect(screen.getByRole("button", { name: "Un instant…" }).disabled).toBe(true);

  terminer(session);
  await waitFor(() => expect(ouvrirSession).toHaveBeenCalledWith(session));
  expect(push).toHaveBeenCalledWith("/");
  expect(screen.getByLabelText("Mot de passe").value).toBe("");
  expect(screen.getByLabelText("Email").value).toBe("");
});

test("l'inscription partenaire affiche les champs adaptés et signale un doublon", async () => {
  envoyer.mockRejectedValue(new ApiErreur("DOUBLON", "Erreur", 409));
  render(<LoginScreen />);
  fireEvent.click(screen.getByRole("button", { name: "Pas encore de compte ? En créer un" }));
  fireEvent.click(screen.getByRole("button", { name: "Partenaire" }));
  expect(screen.queryByLabelText("Téléphone (facultatif)")).toBeNull();
  fireEvent.change(screen.getByLabelText("Raison sociale"), { target: { value: "Exemple" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "partenaire@example.test" } });
  fireEvent.change(screen.getByLabelText(/Mot de passe/), { target: { value: "motdepasse" } });
  fireEvent.change(screen.getByLabelText(/IBAN \(facultatif\)/), { target: { value: "FR123456" } });
  fireEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));

  expect(envoyer).toHaveBeenCalledWith("/inscription", {
    role: "partenaire", nom: "Exemple", email: "partenaire@example.test",
    password: "motdepasse", telephone: "", iban: "FR123456",
  });
  expect((await screen.findByRole("alert")).textContent).toContain("Un compte existe déjà");
  expect(ouvrirSession).not.toHaveBeenCalled();
  expect(push).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Client" }));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByLabelText("Téléphone (facultatif)")).toBeTruthy();
});

test("la navigation change selon le rôle et indique la page active", () => {
  useSession.mockReturnValue({ role: "client", nom: "Alice" });
  usePathname.mockReturnValue("/client/reservation");
  const { rerender } = render(<NavBar />);
  const nav = screen.getAllByRole("navigation", { name: "Navigation principale" })[0];
  expect(within(nav).getByRole("link", { name: "Réservations" }).getAttribute("aria-current")).toBe("page");
  expect(within(nav).getByRole("link", { name: "Messages" })).toBeTruthy();

  useSession.mockReturnValue({ role: "partenaire", nom: "Partenaire" });
  rerender(<NavBar />);
  expect(within(nav).getByRole("link", { name: "Mon espace" })).toBeTruthy();
  expect(within(nav).queryByRole("link", { name: "Réservations" })).toBeNull();
});

test("une déconnexion échouée affiche une erreur et peut être réessayée", async () => {
  useSession.mockReturnValue({ role: "client", nom: "Alice" });
  fermerSession.mockRejectedValueOnce(new Error("échec")).mockResolvedValueOnce(undefined);
  const consoleErreur = vi.spyOn(console, "error").mockImplementation(() => {});
  render(<NavBar />);

  fireEvent.click(screen.getByRole("button", { name: "Quitter" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Déconnexion impossible");
  expect(consoleErreur).toHaveBeenCalled();
  expect(push).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Quitter" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
  expect(screen.queryByRole("alert")).toBeNull();
});
