import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: { unoptimized: true },
  outputFileTracingIncludes: {
    "/api/admin/demo-photos/[index]": ["./src/assets/admin-demo/**/*"],
  },
};

export default nextConfig;
