import { NextResponse, type NextRequest } from "next/server";

/** Origins allowed to call the API (the Vue app). Comma-separated in CORS_ORIGINS. */
const origines = (process.env.CORS_ORIGINS ?? "http://localhost:5173").split(",").map((o) => o.trim());

/** Next 16 "proxy" (formerly middleware): CORS for the Vue app on /api. */
export function proxy(req: NextRequest) {
  const origine = req.headers.get("origin");
  const entetes = new Headers();
  if (origine && origines.includes(origine)) {
    entetes.set("Access-Control-Allow-Origin", origine);
    entetes.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    entetes.set("Access-Control-Allow-Headers", "Content-Type");
    entetes.set("Access-Control-Allow-Credentials", "true");
    entetes.set("Vary", "Origin");
  }
  if (req.method === "OPTIONS") return new NextResponse(null, { status: 204, headers: entetes });

  const res = NextResponse.next();
  entetes.forEach((v, k) => res.headers.set(k, v));
  return res;
}

export const config = { matcher: "/api/:path*" };
