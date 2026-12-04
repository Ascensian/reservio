import { afterEach, expect, test, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("l’API monolithique appelle le service catalogue avec les filtres et le jeton interne", async () => {
  vi.stubEnv("CATALOGUE_SERVICE_URL", "https://catalogue.example.test/");
  vi.stubEnv("CATALOGUE_SERVICE_TOKEN", "test-token");
  const fetchMock = vi.fn().mockResolvedValue(Response.json([]));
  vi.stubGlobal("fetch", fetchMock);
  const { rechercherOffres } = await import("../../apps/server/app/modules/catalogue");

  await rechercherOffres({ ville: "Paris", type: "ACTIVITE" });

  expect(fetchMock).toHaveBeenCalledWith(
    new URL("https://catalogue.example.test/api/offres?ville=Paris&type=ACTIVITE"),
    expect.objectContaining({
      method: "GET",
      cache: "no-store",
      headers: { Authorization: "Bearer test-token" },
    }),
  );
});

test("une offre absente reste un résultat nullable pour les modules consommateurs", async () => {
  vi.stubEnv("CATALOGUE_SERVICE_URL", "http://localhost:3002");
  vi.stubEnv("CATALOGUE_SERVICE_TOKEN", "test-token");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
    Response.json({ erreur: { code: "OFFRE_INTROUVABLE", message: "Offre introuvable." } }, { status: 404 }),
  ));
  const { lireOffre } = await import("../../apps/server/app/modules/catalogue");

  await expect(lireOffre("aaaaaaaa-0000-0000-0000-000000000001")).resolves.toBeNull();
});

test("une indisponibilité du service catalogue remonte comme erreur 503", async () => {
  vi.stubEnv("CATALOGUE_SERVICE_URL", "http://localhost:3002");
  vi.stubEnv("CATALOGUE_SERVICE_TOKEN", "test-token");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
  const { rechercherOffres } = await import("../../apps/server/app/modules/catalogue");

  await expect(rechercherOffres()).rejects.toMatchObject({ code: "CATALOGUE_INDISPONIBLE", status: 503 });
});
