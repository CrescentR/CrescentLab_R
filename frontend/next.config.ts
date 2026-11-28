import type { NextConfig } from "next";

const backendURL = process.env.BACKEND_URL ?? "http://localhost:8091";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  skipTrailingSlashRedirect: true,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  async redirects() {
    return [
      { source: "/p/:slug", destination: "/p/:slug/", permanent: false },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/p/:slug/", destination: `${backendURL}/api/p/:slug/` },
        { source: "/p/:slug/:path*", destination: `${backendURL}/api/p/:slug/:path*` },
        {
          source: "/api/:path*",
          destination: `${backendURL}/api/:path*`,
        },
        {
          source: "/f/:path*",
          destination: `${backendURL}/f/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
