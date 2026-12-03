import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  // The API lives in app/server/api but keeps its public URL, /api (docs/API.md, proxy.ts).
  rewrites: async () => [{ source: "/api/:path*", destination: "/server/api/:path*" }],
  cacheComponents: true,
  partialPrefetching: true,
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
