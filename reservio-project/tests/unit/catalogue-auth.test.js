import { afterEach, expect, test, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
});

test("les routes Catalogue exigent le jeton interservices exact", async () => {
  vi.stubEnv("CATALOGUE_SERVICE_TOKEN", "secret-interservice");
  const { verifierService } = await import("../../apps/catalogue/app/api/_lib/auth");

  expect(() => verifierService(new Request("http://catalogue.test/api/offres", {
    headers: { authorization: "Bearer secret-interservice" },
  }))).not.toThrow();

  expect(() => verifierService(new Request("http://catalogue.test/api/offres"))).toThrow(
    expect.objectContaining({ code: "NON_AUTORISE", status: 401 }),
  );
});

test("le service signale explicitement l’absence du secret attendu", async () => {
  vi.stubEnv("CATALOGUE_SERVICE_TOKEN", "");
  const { verifierService } = await import("../../apps/catalogue/app/api/_lib/auth");

  expect(() => verifierService(new Request("http://catalogue.test/api/offres"))).toThrow(
    "CATALOGUE_SERVICE_TOKEN est requis pour le service Catalogue.",
  );
});
