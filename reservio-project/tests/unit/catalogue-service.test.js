import { afterEach, expect, test, vi } from "vitest";

const queryMock = vi.hoisted(() => vi.fn());

vi.mock("pg", () => ({
  Pool: class {
    query = queryMock;
  },
}));

afterEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  queryMock.mockReset();
});

test("la recherche du catalogue utilise des paramètres SQL et conserve le filtrage actif", async () => {
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5433/catalogue");
  queryMock.mockResolvedValue({ rows: [] });
  const { rechercherOffres } = await import("../../apps/catalogue/app/modules/catalogue");

  await expect(rechercherOffres({ ville: "Paris' OR TRUE --", type: "ACTIVITE" })).resolves.toEqual([]);

  expect(queryMock).toHaveBeenCalledWith(
    expect.stringContaining("WHERE actif = TRUE AND ville ILIKE $1 AND type_offre = $2"),
    ["%Paris' OR TRUE --%", "ACTIVITE"],
  );
});

test("la publication arrondit le prix et nettoie les champs avant l'insertion PostgreSQL", async () => {
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5433/catalogue");
  queryMock.mockResolvedValue({
    rows: [{
      id: "aaaaaaaa-0000-0000-0000-000000000001",
      partenaire_id: "11111111-1111-1111-1111-111111111111",
      type_offre: "HEBERGEMENT",
      titre: "Chalet",
      ville: "Paris",
      prix_nuit_ou_unite: "12.35",
      actif: true,
      mis_a_jour_le: "2026-01-01T00:00:00.000Z",
    }],
  });
  const { publierOffre } = await import("../../apps/catalogue/app/modules/catalogue");

  const offre = await publierOffre({
    partenaireId: "11111111-1111-1111-1111-111111111111",
    type: "HEBERGEMENT",
    titre: " Chalet ",
    ville: " Paris ",
    prix: 12.345,
  });

  expect(queryMock.mock.calls[0][1]).toEqual([
    "11111111-1111-1111-1111-111111111111",
    "HEBERGEMENT",
    "Chalet",
    "Paris",
    12.35,
  ]);
  expect(offre.prix).toBe(12.35);
});
