/**
 * Shared helpers for the REST API (the "_lib" folder is private: Next.js doesn't route it).
 * Error format, for every endpoint: { "erreur": { "code": "...", "message": "..." } }
 */
import { connection } from "next/server";
import { demarrerApplication } from "@/modules/bootstrap";
import { ErreurMetier } from "@/modules/shared/kernel";

/** Answers depend on who is logged in and may carry session cookies: no cache may keep them. */
const headers = { "Cache-Control": "private, no-store" };

export async function repondre(action: () => Promise<unknown>, status = 200): Promise<Response> {
  await connection(); // always run at request time, never prerendered at build
  try {
    demarrerApplication();
    return Response.json(await action(), { status, headers });
  } catch (err) {
    if (err instanceof ErreurMetier)
      return Response.json({ erreur: { code: err.code, message: err.message } }, { status: err.status, headers });
    console.error("[api]", err);
    return Response.json({ erreur: { code: "ERREUR_INTERNE", message: "Erreur interne du serveur." } }, { status: 500, headers });
  }
}

export async function corpsJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await req.json();
    if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    /* falls through */
  }
  throw new ErreurMetier("JSON_INVALIDE", "Le corps de la requête doit être un objet JSON.");
}

export function introuvable(code: string, message: string): never {
  throw new ErreurMetier(code, message, 404);
}

/** Reads an optional string field from a JSON body. */
export const texte = (b: Record<string, unknown>, k: string) => (typeof b[k] === "string" ? (b[k] as string) : undefined);
