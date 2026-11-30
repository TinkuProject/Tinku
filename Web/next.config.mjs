import path from "node:path";
import { fileURLToPath } from "node:url";
import publicConfig from "../deploy/public-config.cjs";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const domains = publicConfig.loadDomains();

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: {
    root: projectRoot,
  },
  async headers() {
    const headers = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=(self)",
      },
      {
        key: "Content-Security-Policy",
        value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'",
      },
    ];

    if (process.env.NODE_ENV === "production") {
      headers.push({
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains",
      });
    }

    return [{ source: "/:path*", headers }];
  },
  async redirects() {
    return [
      {
        source: domains.apkLatestPath,
        destination: `${domains.apiOrigin}${domains.apkLatestPath}`,
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
