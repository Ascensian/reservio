const users = new Map();
const profiles = new Map();
const jwt = (id) => ["e30", Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url"), "signature"].join(".");
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (!url.hostname.endsWith(".supabase.co")) throw new Error("Unmocked outbound request");
  const method = init.method || (input instanceof Request ? input.method : "GET");
  const headers = new Headers(init.headers || (input instanceof Request ? input.headers : {}));
  const body = init.body ? JSON.parse(init.body) : {};
  if (url.pathname === "/auth/v1/settings") return json({ mailer_autoconfirm: true, disable_signup: false });
  if (url.pathname === "/auth/v1/signup" || url.pathname === "/auth/v1/token") {
    let user;
    if (url.pathname.endsWith("/signup")) {
      if (users.has(body.email)) return json({ code: "user_already_exists", msg: "exists" }, 422);
      const id = users.size === 0 ? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" : "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
      user = { id, email: body.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
      users.set(body.email, { user, password: body.password });
    } else {
      const account = users.get(body.email);
      if (!account || account.password !== body.password) return json({ code: "invalid_credentials", msg: "Invalid login credentials" }, 400);
      user = account.user;
    }
    return json({ user, access_token: jwt(user.id), refresh_token: user.id, expires_in: 3600, token_type: "bearer" });
  }
  if (url.pathname === "/auth/v1/user") {
    const token = (headers.get("authorization") || "").replace(/^Bearer /, "");
    const sub = token.split(".")[1] && JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub;
    const match = [...users.values()].find(({ user }) => user.id === sub);
    return match ? json(match.user) : json({ code: "bad_jwt", msg: "Invalid token" }, 401);
  }
  if (url.pathname === "/auth/v1/logout") return new Response(null, { status: 204 });
  if (url.pathname === "/rest/v1/offres") {
    const offres = [
      { id: "11111111-1111-4111-8111-111111111111", partenaire_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", titre: "Visite", ville: "Paris", type_offre: "ACTIVITE", prix_nuit_ou_unite: 20, actif: true, mis_a_jour_le: "2026-01-01T00:00:00Z" },
      { id: "22222222-2222-4222-8222-222222222222", partenaire_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", titre: "Chalet", ville: "Lyon", type_offre: "HEBERGEMENT", prix_nuit_ou_unite: 100, actif: true, mis_a_jour_le: "2026-01-01T00:00:00Z" },
    ];
    const ville = url.searchParams.get("ville")?.replace(/^ilike\.%|%$/g, "").toLowerCase();
    const type = url.searchParams.get("type_offre")?.replace(/^eq\./, "");
    return json(offres.filter((o) => (!ville || o.ville.toLowerCase().includes(ville)) && (!type || o.type_offre === type)));
  }
  if (url.pathname === "/rest/v1/utilisateurs" || url.pathname === "/rest/v1/comptes") {
    const table = url.pathname.endsWith("/comptes") ? "partenaire" : "client";
    if (method === "POST") {
      const row = { ...body, cree_le: new Date().toISOString(), dernier_sejour_le: null, telephone: body.telephone ?? null, iban_masque: body.iban_masque ?? null, taux_commission: 15 };
      profiles.set(`${table}:${row.id}`, row);
      return json(row, 201);
    }
    const id = url.searchParams.get("id")?.replace(/^eq\./, "");
    const email = url.searchParams.get(table === "client" ? "email" : "email_contact")?.replace(/^eq\./, "");
    const row = id ? profiles.get(`${table}:${id}`) : [...profiles.entries()].find(([k, v]) => k.startsWith(`${table}:`) && (v.email === email || v.email_contact === email))?.[1];
    return json(row ? [row] : []);
  }
  throw new Error(`Unexpected mocked endpoint ${url.pathname}`);
};
