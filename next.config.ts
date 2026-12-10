import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The vector index is read from disk at runtime, so ship it with the API functions on Vercel.
  outputFileTracingIncludes: {
    "/api/ask": ["./data/index.json"],
    "/api/status": ["./data/index.json"],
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
