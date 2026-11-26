import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Published data is versioned beside web/, and must be bundled on every host.
  turbopack: { root: path.resolve(import.meta.dirname, "..") },
  async redirects() {
    return ["/studies/stained-glass", "/studies/paper-city"].map(source => ({
      source,
      destination: "/studies/little-prince",
      permanent: true,
    }));
  },
};

export default nextConfig;
