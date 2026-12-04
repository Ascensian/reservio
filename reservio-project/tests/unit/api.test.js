import { afterEach, expect, test, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("le client appelle la passerelle sur sa propre origine et envoie les cookies", async () => {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify([]), { headers: { "Content-Type": "application/json" } }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const { lire } = await import("../../apps/client/app/client/repositories/httpRepository");

  await lire("/offres");

  expect(fetchMock).toHaveBeenCalledWith(
    "/api/offres",
    expect.objectContaining({ credentials: "include" }),
  );
});
