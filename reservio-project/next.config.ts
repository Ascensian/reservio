import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  // The API lives in app/server/api but keeps its public URL, /api (docs/API.md, proxy.ts).
  rewrites: async () => [{ source: "/api/:path*", destination: "/server/api/:path*" }],
  // Small server for the Docker image (Dockerfile). Not for `npm start`, which needs the normal build.
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
  serverExternalPackages: ["@platformatic/kafka"],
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
