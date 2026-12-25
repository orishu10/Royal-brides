import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // product photos (up to 5MB) are uploaded through a Server Action
    serverActions: { bodySizeLimit: "6mb" },
  },
  images: {
    localPatterns: [
      { pathname: "/product-images/**" }, // ?v=<imageKey>, checked by the route
      { pathname: "/**", search: "" },
    ],
  },
  // All our domains → the main site (APP_URL), keeping the path. The main host itself is
  // skipped (no redirect loop), so APP_URL can be either domain. Temporary (307) on purpose:
  // browsers cache 301s for good, which hurts while the domains are still being set up.
  async redirects() {
    const target = process.env.APP_URL;
    if (!target || target.includes("localhost")) return [];
    const mainHost = new URL(target).host;
    const ourDomains = ["royalbrides.co.il", "xn--9dbaqbdbn9ge.xn--4dbrk0ce"]; // + כלותמלכות.ישראל
    return ourDomains
      .flatMap((d) => [d, `www.${d}`])
      .filter((host) => host !== mainHost)
      .map((host) => ({
        source: "/:path*",
        has: [{ type: "host" as const, value: host }],
        destination: `${target}/:path*`,
        permanent: false,
      }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
