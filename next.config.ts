import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Onboarding uploads Excel files of up to 5 MB.
  experimental: { serverActions: { bodySizeLimit: '6mb' } },
  /* config options here */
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
