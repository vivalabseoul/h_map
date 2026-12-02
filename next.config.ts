import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  async headers() {
    // Account and dashboard areas must never show up in search results, whatever links point to them
    return [
      {
        source: '/:locale(ko|en|ja|zh)/:area(admin|my|instructor|market_coordinator)/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
    ];
  },
};

export default nextConfig;
