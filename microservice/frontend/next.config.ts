import type { NextConfig } from "next";

/**
 * V2 : le front n'a plus de backend. Toutes les requêtes /api/* sont relayées à l'API Gateway,
 * qui valide le JWT et route vers les microservices. GATEWAY_URL est lu au moment du build.
 */
const GATEWAY_URL = process.env.GATEWAY_URL ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  async rewrites() {
    return [
      { source: "/api/:chemin*", destination: `${GATEWAY_URL}/api/:chemin*` },
      // État de santé agrégé, affiché dans l'espace administrateur.
      { source: "/sante-systeme", destination: `${GATEWAY_URL}/health` },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
