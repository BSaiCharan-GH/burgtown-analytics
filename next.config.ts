import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  outputFileTracingIncludes: {
    "/api/analytics": ["./data/pos_data.db", "./data/default_analytics.json"],
  },
};

export default nextConfig;