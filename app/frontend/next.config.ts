import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/*": ["./demo/orders_clean.csv"],
  },
};

export default nextConfig;
