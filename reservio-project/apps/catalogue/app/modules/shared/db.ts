import { Pool } from "pg";

type CatalogueGlobal = typeof globalThis & { reservioCataloguePool?: Pool };

function pool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL est requis pour le service Catalogue.");

  const global = globalThis as CatalogueGlobal;
  global.reservioCataloguePool ??= new Pool({
    connectionString,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
    max: 10,
    ...(process.env.DATABASE_SSL === "true" ? { ssl: { rejectUnauthorized: true } } : {}),
  });
  return global.reservioCataloguePool;
}

export const queryCatalogue = <Row extends object>(sql: string, values: unknown[] = []) =>
  pool().query<Row>(sql, values);

export async function verifierConnexionCatalogue() {
  await queryCatalogue("SELECT 1");
}
