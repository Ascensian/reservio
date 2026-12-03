import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { after, before, test } from "node:test";

let server;
let base;

before(async () => {
  const listener = createServer();
  await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
  const { port } = listener.address();
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: {
      ...process.env,
      NODE_OPTIONS: `--require="${resolve("tests/supabase-mock.cjs")}"`,
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test-key",
      SUPABASE_SECRET_KEY: "test-key",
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
});

const id = "00000000-0000-4000-8000-000000000001";

test("les données privées sont inaccessibles sans session, y compris via le chemin interne", async () => {
  const paths = [
    `/api/clients/${id}`, `/api/clients/${id}/reservations`, `/api/clients/${id}/notifications`,
    `/api/partenaires/${id}`, `/api/partenaires/${id}/offres`, `/api/partenaires/${id}/reversements`,
    `/api/reservations/${id}`, `/server/api/clients/${id}`,
  ];
  for (const path of paths) {
    const response = await fetch(base + path);
    assert.equal(response.status, 401, path);
  }
  assert.equal(await (await fetch(`${base}/api/session`)).json(), null);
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
