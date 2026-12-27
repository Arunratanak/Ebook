import type { NextConfig } from "next";

// Cloudflare serves the site as static files. The only server code is the
// book proxy in worker/index.ts.
const nextConfig: NextConfig = {
  output: "export",
};

export default nextConfig;
