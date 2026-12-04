import { connection } from "next/server";
import { verifierConnexionCatalogue } from "../../modules/shared/db";

export async function GET() {
  await connection();
  if (!process.env.CATALOGUE_SERVICE_TOKEN) return Response.json({ ok: false }, { status: 503 });
  try {
    await verifierConnexionCatalogue();
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[catalogue] Base PostgreSQL indisponible.", error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
