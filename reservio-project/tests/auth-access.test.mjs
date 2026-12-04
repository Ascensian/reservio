import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer as createTcpServer } from "node:net";
import { createServer as createHttpServer } from "node:http";
import { resolve } from "node:path";
import { after, before, test } from "node:test";

let server;
let catalogueServer;
let base;

before(async () => {
  catalogueServer = createHttpServer((req, res) => {
    if (req.headers.authorization !== "Bearer test-catalogue-token") {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ erreur: { code: "NON_AUTORISE", message: "Authentification requise." } }));
      return;
    }

    const url = new URL(req.url, "http://catalogue.test");
    if (req.method === "GET" && url.pathname === "/api/offres") {
      const offres = [{
        id: "aaaaaaaa-0000-0000-0000-000000000003",
        partenaireId: "22222222-2222-2222-2222-222222222222",
        type: "ACTIVITE",
        titre: "Visite",
        ville: "Paris",
        prix: 45,
        actif: true,
        misAJourLe: new Date().toISOString(),
      }].filter((offre) =>
        (!url.searchParams.has("ville") || offre.ville.toLowerCase().includes(url.searchParams.get("ville").toLowerCase())) &&
        (!url.searchParams.has("type") || offre.type === url.searchParams.get("type"))
      );
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(offres));
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ erreur: { code: "NON_TROUVE", message: "Route de test inconnue." } }));
  });
  await new Promise((resolve) => catalogueServer.listen(0, "127.0.0.1", resolve));
  const cataloguePort = catalogueServer.address().port;

  const listener = createTcpServer();
  await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
  const { port } = listener.address();
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: resolve("apps/server"),
    env: {
      ...process.env,
      NODE_OPTIONS: `--require="${resolve("tests/supabase-mock.cjs")}"`,
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test-key",
      SUPABASE_SECRET_KEY: "test-key",
      CORS_ORIGINS: "http://localhost:3000",
      CATALOGUE_SERVICE_URL: `http://127.0.0.1:${cataloguePort}`,
      CATALOGUE_SERVICE_TOKEN: "test-catalogue-token",
    },
    stdio: "ignore",
  });
  let ready = false;
  for (let i = 0; i < 50; i++) {
    if (server.exitCode !== null) throw new Error("Le serveur de test s'est arrêté avant son démarrage.");
    try {
      await fetch(`${base}/api/session`);
      ready = true;
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  if (!ready) throw new Error("Le serveur de test n'a pas démarré.");
});

after(async () => {
  if (server && server.exitCode === null) {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    server.kill();
    await exited;
  }
  if (catalogueServer) {
    await new Promise((resolve, reject) =>
      catalogueServer.close((error) => error ? reject(error) : resolve())
    );
  }
});

const id = "00000000-0000-4000-8000-000000000001";

test("les données privées sont inaccessibles sans session", async () => {
  const paths = [
    `/api/clients/${id}`, `/api/clients/${id}/reservations`, `/api/clients/${id}/notifications`,
    `/api/partenaires/${id}`, `/api/partenaires/${id}/offres`, `/api/partenaires/${id}/reversements`,
    `/api/reservations/${id}`,
  ];
  for (const path of paths) {
    const response = await fetch(base + path);
    assert.equal(response.status, 401, path);
  }
  assert.equal(await (await fetch(`${base}/api/session`)).json(), null);
});

test("la passerelle route les requêtes et bloque l'accès direct aux routes internes", async () => {
  const res = await fetch(`${base}/api/offres?ville=Paris&type=ACTIVITE`, { headers: { "X-Request-Id": "client-id" } });
  const body = await res.text();
  assert.equal(res.status, 200, body);
  const offres = JSON.parse(body);
  assert.equal(offres.length, 1);
  assert.equal(offres[0].titre, "Visite");
  assert.match(res.headers.get("x-request-id"), /^[0-9a-f-]{36}$/i);
  assert.notEqual(res.headers.get("x-request-id"), "client-id");
  for (const path of ["/server/api/session", "/server/api/offres", `/server/api/clients/${id}`]) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
});

test("la passerelle applique CORS sans autoriser d'origine étrangère", async () => {
  const preflight = await fetch(`${base}/api/session`, {
    method: "OPTIONS",
    headers: { Origin: "http://localhost:3000", "Access-Control-Request-Method": "GET" },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), "http://localhost:3000");
  assert.equal(preflight.headers.get("access-control-allow-credentials"), "true");
  assert.match(preflight.headers.get("vary"), /origin/i);
  assert.match(preflight.headers.get("access-control-expose-headers"), /x-request-id/i);
  const protectedResponse = await fetch(`${base}/api/clients/${id}`, { headers: { Origin: "http://localhost:3000" } });
  assert.equal(protectedResponse.status, 401);
  assert.equal(protectedResponse.headers.get("access-control-allow-origin"), "http://localhost:3000");
  assert.equal(protectedResponse.headers.get("access-control-allow-credentials"), "true");
  const foreign = await fetch(`${base}/api/session`, { headers: { Origin: "https://attacker.example" } });
  assert.equal(foreign.headers.get("access-control-allow-origin"), null);
});

test("les modifications refusent les origines étrangères et les sessions absentes", async () => {
  const path = `/api/reservations/${id}/annulation`;
  const foreign = await fetch(base + path, { method: "POST", headers: { Origin: "https://attacker.example" } });
  assert.equal(foreign.status, 403);
  const sameOrigin = await fetch(base + path, { method: "POST", headers: { Origin: base } });
  assert.equal(sameOrigin.status, 401);
  const login = await fetch(`${base}/api/connexion`, { method: "POST", headers: { Origin: "https://attacker.example" } });
  assert.equal(login.status, 403);
});

test("inscription, connexion et accès aux seules ressources du compte", async () => {
  async function request(jar, path, method = "GET", data) {
    const headers = {};
    if (method !== "GET") headers.Origin = base;
    if (data) headers["Content-Type"] = "application/json";
    if (jar.size) headers.Cookie = [...jar].map(([key, value]) => `${key}=${value}`).join("; ");
    const response = await fetch(base + path, { method, headers, ...(data ? { body: JSON.stringify(data) } : {}) });
    const cookies = response.headers.getSetCookie();
    for (const cookie of cookies) {
      const pair = cookie.split(";")[0];
      const separator = pair.indexOf("=");
      const key = pair.slice(0, separator);
      const value = pair.slice(separator + 1);
      if (value) jar.set(key, value);
      else jar.delete(key);
    }
    return { status: response.status, body: await response.json(), cookies };
  }

  const client = new Map();
  const partenaire = new Map();
  const connexion = new Map();
  const password = "example-password-123";
  const inscrit = await request(client, "/api/inscription", "POST", { role: "client", nom: "Alice", email: "alice@example.invalid", password });
  assert.equal(inscrit.status, 201);
  assert.ok(inscrit.cookies.length > 0 && inscrit.cookies.every((cookie) => /; HttpOnly/i.test(cookie)));
  assert.ok(inscrit.cookies.every((cookie) => /; Secure/i.test(cookie) && /; SameSite=None/i.test(cookie)));
  const partner = await request(partenaire, "/api/inscription", "POST", { role: "partenaire", nom: "Partenaire", email: "partner@example.invalid", password });
  assert.equal(partner.status, 201);
  assert.equal((await request(client, "/api/session")).body.id, inscrit.body.id);
  assert.equal((await request(client, `/api/clients/${inscrit.body.id}`)).status, 200);
  assert.equal((await request(client, `/api/partenaires/${partner.body.id}`)).status, 403);
  assert.equal((await request(client, `/api/partenaires/${partner.body.id}/offres`)).status, 403);
  assert.equal((await request(connexion, "/api/connexion", "POST", { role: "client", email: "alice@example.invalid", password: "incorrect-password" })).status, 401);
  assert.equal((await request(connexion, "/api/connexion", "POST", { role: "client", email: "alice@example.invalid", password })).body.id, inscrit.body.id);
  assert.equal((await request(connexion, "/api/deconnexion", "POST")).status, 200);
  assert.equal((await request(connexion, "/api/session")).body, null);
});
