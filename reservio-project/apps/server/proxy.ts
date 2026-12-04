import { NextResponse, type NextRequest } from "next/server";

const origines = (process.env.CORS_ORIGINS ?? "http://localhost:3000").split(",").map((o) => o.trim());

export function proxy(req: NextRequest) {
  const requestId = crypto.randomUUID();
  const origine = req.headers.get("origin");
  const entetes = new Headers();
  entetes.set("Vary", "Origin");
  entetes.set("X-Request-Id", requestId);
  if (origine && origines.includes(origine)) {
    entetes.set("Access-Control-Allow-Origin", origine);
    entetes.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    entetes.set("Access-Control-Allow-Headers", "Content-Type");
    entetes.set("Access-Control-Allow-Credentials", "true");
    entetes.set("Access-Control-Expose-Headers", "X-Request-Id");
  }
  if (req.method === "OPTIONS") return new NextResponse(null, { status: 204, headers: entetes });

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("X-Request-Id", requestId);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  entetes.forEach((v, k) => res.headers.set(k, v));
  return res;
}

export const config = { matcher: "/api/:path*" };
