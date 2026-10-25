import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Published data is versioned beside web/, and must be bundled on every host.
  turbopack: { root: path.resolve(import.meta.dirname, "..") },
};

export default nextConfig;
