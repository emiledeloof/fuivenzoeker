import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // The SQL migrations are read from disk at startup, so tracing cannot find them.
  outputFileTracingIncludes: { "/*": ["./drizzle/**/*"] },
  cacheComponents: true,
  partialPrefetching: true,
  // Phone photos easily pass the 1 MB default.
  experimental: { serverActions: { bodySizeLimit: "10mb" } },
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
