import assert from "node:assert/strict";
import { test } from "node:test";
import { createJiti } from "jiti";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server.js";
import { NextRequest } from "next/server.js";

process.env.CORS_ORIGINS = "https://front.example, https://other.example ";
const { proxy, config } = createJiti(import.meta.url)("../apps/server/proxy.ts");

function request(path, options) {
  return new NextRequest(`https://api.example${path}`, options);
}

test("la passerelle ne s'applique qu'aux routes API", () => {
  for (const [url, expected] of [
    ["/api", true],
    ["/api/session", true],
    ["/api/clients/123", true],
    ["/server/api/session", false],
    ["/apiculture", false],
    ["/", false],
  ]) {
    assert.equal(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url }), expected, url);
  }
});

test("une requête ordinaire conserve ses informations et reçoit un nouvel identifiant", () => {
  const headers = {
    origin: "https://front.example",
    cookie: "session=exemple",
    authorization: "Bearer exemple",
    "x-request-id": "client-id",
  };
  const response = proxy(request("/api/session", { headers }));
  const id = response.headers.get("x-request-id");

  assert.equal(response.headers.get("x-middleware-next"), "1");
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.notEqual(id, headers["x-request-id"]);
  assert.equal(response.headers.get("x-middleware-request-x-request-id"), id);
  assert.equal(response.headers.get("x-middleware-request-cookie"), headers.cookie);
  assert.equal(response.headers.get("x-middleware-request-authorization"), headers.authorization);
  assert.equal(response.headers.get("x-middleware-request-origin"), headers.origin);
  assert.notEqual(proxy(request("/api/session")).headers.get("x-request-id"), id);
});

test("une origine autorisée reçoit les en-têtes CORS sur une requête ordinaire", () => {
  const response = proxy(request("/api/session", { headers: { origin: "https://other.example" } }));

  assert.equal(response.headers.get("access-control-allow-origin"), "https://other.example");
  assert.equal(response.headers.get("access-control-allow-credentials"), "true");
  assert.equal(response.headers.get("access-control-expose-headers"), "X-Request-Id");
  assert.match(response.headers.get("vary"), /origin/i);
});

test("une requête OPTIONS autorisée reçoit une réponse preflight sans passage à la route", () => {
  const response = proxy(request("/api/session", {
    method: "OPTIONS",
    headers: { origin: "https://front.example", "access-control-request-method": "POST" },
  }));

  assert.equal(response.status, 204);
  assert.equal(response.body, null);
  assert.equal(response.headers.get("x-middleware-next"), null);
  assert.equal(response.headers.get("access-control-allow-origin"), "https://front.example");
  assert.equal(response.headers.get("access-control-allow-credentials"), "true");
  assert.match(response.headers.get("access-control-allow-methods"), /\bPOST\b/);
  assert.match(response.headers.get("access-control-allow-headers"), /content-type/i);
  assert.ok(response.headers.get("x-request-id"));
});

test("une origine étrangère ou absente ne reçoit aucune autorisation CORS", () => {
  for (const method of ["GET", "OPTIONS"]) {
    for (const headers of [{ origin: "https://attacker.example" }, {}]) {
      const response = proxy(request("/api/session", { method, headers }));
      assert.equal(response.headers.get("access-control-allow-origin"), null);
      assert.equal(response.headers.get("access-control-allow-credentials"), null);
      assert.equal(response.headers.get("access-control-expose-headers"), null);
      assert.match(response.headers.get("vary"), /origin/i);
      assert.equal(response.status, method === "OPTIONS" ? 204 : 200);
      assert.equal(response.headers.get("x-middleware-next"), method === "GET" ? "1" : null);
    }
  }
});
