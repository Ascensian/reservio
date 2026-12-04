import { afterEach, expect, test, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("la passerelle relaie le chemin, la query et les cookies vers le monolithe", async () => {
  vi.stubEnv("API_GATEWAY_TARGET_URL", "https://api.example.test/");
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify([{ id: "offre-1" }]), {
      headers: { "Content-Type": "application/json", "Set-Cookie": "session=abc; HttpOnly" },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const { GET } = await import("../../apps/client/app/api/[...path]/route");

  const response = await GET(
    new Request("https://client.example.test/api/offres?ville=Lyon", {
      headers: {
        cookie: "session=abc",
        host: "client.example.test",
        origin: "https://client.example.test",
      },
    }),
    { params: Promise.resolve({ path: ["offres"] }) },
  );

  expect(fetchMock).toHaveBeenCalledWith(
    new URL("https://api.example.test/api/offres?ville=Lyon"),
    expect.objectContaining({
      method: "GET",
      cache: "no-store",
    }),
  );
  expect(fetchMock.mock.calls[0][1].headers.get("cookie")).toBe("session=abc");
  expect(fetchMock.mock.calls[0][1].headers.get("origin")).toBe("https://client.example.test");
  expect(fetchMock.mock.calls[0][1].headers.get("host")).toBeNull();
  expect(response.status).toBe(200);
  expect(response.headers.get("set-cookie")).toContain("session=abc");
  await expect(response.json()).resolves.toEqual([{ id: "offre-1" }]);
});

test("la passerelle relaie le corps et le statut des mutations", async () => {
  vi.stubEnv("API_GATEWAY_TARGET_URL", "http://localhost:3001");
  const fetchMock = vi.fn().mockResolvedValue(
    Response.json({ erreur: { code: "CONFLIT", message: "Déjà présent." } }, { status: 409 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const { POST } = await import("../../apps/client/app/api/[...path]/route");

  const response = await POST(
    new Request("http://localhost:3000/api/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "test@example.test" }),
    }),
    { params: Promise.resolve({ path: ["connexion"] }) },
  );

  expect(fetchMock.mock.calls[0][0].href).toBe("http://localhost:3001/api/connexion");
  expect(JSON.parse(Buffer.from(fetchMock.mock.calls[0][1].body).toString())).toEqual({
    email: "test@example.test",
  });
  expect(response.status).toBe(409);
  await expect(response.json()).resolves.toEqual({
    erreur: { code: "CONFLIT", message: "Déjà présent." },
  });
});
