/**
 * Table de routage de l'API Gateway : chemin public -> microservice (réseau privé).
 * La passerelle retire « /api » : /api/offres/123 -> http://catalogue:3000/offres/123.
 */
import { variable } from "../../shared/kernel.ts";
import type { Role } from "../../shared/http.ts";

export const SERVICES = {
  catalogue: variable("CATALOGUE_URL", "http://catalogue:3000"),
  clients: variable("CLIENTS_URL", "http://clients:3000"),
  partenaires: variable("PARTENAIRES_URL", "http://partenaires:3000"),
  reservation: variable("RESERVATION_URL", "http://reservation:3000"),
  paiement: variable("PAIEMENT_URL", "http://paiement:3000"),
  notifications: variable("NOTIFICATIONS_URL", "http://notifications:3000"),
  pms: variable("PMS_URL", "http://pms:3000"),
} as const;

export type NomService = keyof typeof SERVICES;

export interface Route {
  prefixe: string;
  service: NomService;
  /** Rôles exigés par la passerelle (contrôle grossier ; le service affine : propriétaire, etc.). */
  roles?: Role[];
}

// L'ordre compte : le premier préfixe qui correspond gagne.
export const ROUTES: Route[] = [
  { prefixe: "/api/admin/offres", service: "catalogue", roles: ["admin"] },
  { prefixe: "/api/admin/clients", service: "clients", roles: ["admin"] },
  { prefixe: "/api/admin/partenaires", service: "partenaires", roles: ["admin"] },
  { prefixe: "/api/admin/reservations", service: "reservation", roles: ["admin"] },
  { prefixe: "/api/admin/statistiques", service: "reservation", roles: ["admin"] },
  { prefixe: "/api/admin/transactions", service: "paiement", roles: ["admin"] },
  { prefixe: "/api/admin/reversements", service: "paiement", roles: ["admin"] },
  { prefixe: "/api/admin/notifications", service: "notifications", roles: ["admin"] },
  { prefixe: "/api/admin/pms", service: "pms", roles: ["admin"] },
  { prefixe: "/api/offres", service: "catalogue" },
  { prefixe: "/api/clients", service: "clients" },
  { prefixe: "/api/partenaires", service: "partenaires" },
  { prefixe: "/api/reservations", service: "reservation", roles: ["client", "admin"] },
  { prefixe: "/api/paiements", service: "paiement", roles: ["partenaire"] },
  { prefixe: "/api/notifications", service: "notifications", roles: ["client"] },
  { prefixe: "/api/pms", service: "pms", roles: ["partenaire"] },
];

/** Routes accessibles sans jeton. Un jeton présent doit quand même être valide. */
const PUBLIQUES: [string, RegExp][] = [
  ["GET", /^\/api\/offres(\/[0-9a-f-]{36})?$/i],
  ["GET", /^\/api\/partenaires$/],
  ["POST", /^\/api\/clients\/inscription$/],
  ["POST", /^\/api\/partenaires\/inscription$/],
];

export const estPublique = (method: string, chemin: string) =>
  PUBLIQUES.some(([m, re]) => (m === method || (m === "GET" && method === "HEAD")) && re.test(chemin));

export function trouverRoute(chemin: string): Route | null {
  return ROUTES.find((r) => chemin === r.prefixe || chemin.startsWith(`${r.prefixe}/`)) ?? null;
}
