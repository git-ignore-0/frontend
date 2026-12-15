import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  output: "standalone",
  // The standalone calendar resolves farms.js relative to its directory URL.
  skipTrailingSlashRedirect: true,
  async redirects() {
    return [
      {source: "/:calendar(lich-gieo-trong$)", destination: "/lich-gieo-trong/", permanent: true},
      // Preserve Next's default slash removal everywhere else.
      {source: "/:path((?!lich-gieo-trong/$).+)/", destination: "/:path", permanent: true},
    ];
  },
  async rewrites() {
    return [
      {source: "/lich-gieo-trong/", destination: "/lich-gieo-trong/index.html"},
    ];
  },
  devIndicators: false,
  agentRules: false,
  experimental: {
    useTypeScriptCli: false
  }
};
export default nextConfig;
