/**
 * Création des comptes dans Keycloak (fournisseur d'identité) à l'inscription.
 * Le service s'authentifie avec son compte de service « reservio-services » (client_credentials),
 * qui a seulement les droits manage-users / view-users du realm.
 * L'identifiant Keycloak (claim « sub » du JWT) devient l'identifiant du client ou du partenaire.
 */
import { ErreurMetier, variable } from "./kernel.ts";
import type { Role } from "./http.ts";

const base = () => variable("KEYCLOAK_URL", "http://keycloak:8080");
const realm = () => variable("KEYCLOAK_REALM", "reservio");

let jeton: { valeur: string; expire: number } | null = null;

async function jetonService(): Promise<string> {
  if (jeton && jeton.expire > Date.now() + 10_000) return jeton.valeur;
  const res = await fetch(`${base()}/realms/${realm()}/protocol/openid-connect/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: variable("KEYCLOAK_SERVICE_CLIENT_ID", "reservio-services"),
      client_secret: variable("KEYCLOAK_SERVICE_CLIENT_SECRET"),
    }),
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) throw new Error(`Keycloak : jeton de service refusé (${res.status}) ${await res.text()}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  jeton = { valeur: j.access_token, expire: Date.now() + j.expires_in * 1000 };
  return jeton.valeur;
}

async function admin(chemin: string, init: RequestInit = {}) {
  return fetch(`${base()}/admin/realms/${realm()}${chemin}`, {
    ...init,
    headers: { authorization: `Bearer ${await jetonService()}`, "content-type": "application/json", ...init.headers },
    signal: AbortSignal.timeout(5_000),
  });
}

export async function creerCompte(c: { email: string; motDePasse: string; nom: string; role: Role }): Promise<string> {
  const [prenom, ...reste] = c.nom.trim().split(/\s+/);
  const res = await admin("/users", {
    method: "POST",
    body: JSON.stringify({
      username: c.email,
      email: c.email,
      firstName: prenom,
      lastName: reste.join(" ") || prenom,
      enabled: true,
      emailVerified: true,
      credentials: [{ type: "password", value: c.motDePasse, temporary: false }],
    }),
  });
  if (res.status === 409) throw new ErreurMetier("DOUBLON", "Un compte existe déjà avec cet email.", 409);
  if (res.status === 400) {
    const detail = (await res.json().catch(() => ({}))) as { errorMessage?: string };
    throw new ErreurMetier("INSCRIPTION_INVALIDE", `Inscription refusée par Keycloak : ${detail.errorMessage ?? "données invalides"}.`);
  }
  if (res.status !== 201) throw new Error(`Keycloak : création du compte refusée (${res.status}) ${await res.text()}`);
  const id = res.headers.get("location")?.split("/").pop();
  if (!id) throw new Error("Keycloak : identifiant du compte introuvable");

  try {
    const r = await admin(`/roles/${c.role}`);
    if (!r.ok) throw new Error(`rôle ${c.role} introuvable (${r.status})`);
    const role = await r.json();
    const m = await admin(`/users/${id}/role-mappings/realm`, { method: "POST", body: JSON.stringify([role]) });
    if (!m.ok) throw new Error(`attribution du rôle refusée (${m.status})`);
  } catch (e) {
    await supprimerCompte(id);
    throw e;
  }
  return id;
}

/** Compensation : supprime le compte Keycloak si le profil n'a pas pu être créé. */
export async function supprimerCompte(id: string) {
  await admin(`/users/${id}`, { method: "DELETE" }).catch((e) => console.error("[keycloak] suppression impossible", e));
}

export const MOT_DE_PASSE_VALIDE = (p: string) => p.length >= 8 && Buffer.byteLength(p) <= 72;
