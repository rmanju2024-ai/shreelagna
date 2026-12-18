import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL?.includes("supabase.co")
  ? process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "")
  : "https://polctldhftsztcjwsvel.supabase.co";

const siteHost = process.env.NEXT_PUBLIC_SITE_URL
  ? process.env.NEXT_PUBLIC_SITE_URL.replace(/^https?:\/\//, "").replace(/\/$/, "")
  : "www.marriageconnect.in";

const buildId = process.env.RENDER_GIT_COMMIT ?? String(Date.now());

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: buildId },
  poweredByHeader: false,
  compress: true,
  experimental: {
    optimizePackageImports: ["@supabase/supabase-js", "@supabase/ssr"],
    serverActions: {
      bodySizeLimit: "6mb",
      allowedOrigins: [siteHost, "www.marriageconnect.in", "marriageconnect.in", "localhost:3000"],
    },
    staleTimes: {
      dynamic: 300,
      static: 300,
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    deviceSizes: [360, 640, 828, 1080, 1440],
    imageSizes: [32, 64, 128, 256],
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co" }],
  },
  async redirects() {
    return [
      {
        source: "/auth/v1/:path*",
        destination: `${supabaseHost}/auth/v1/:path*`,
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
              "style-src 'self' 'unsafe-inline'",
              `img-src 'self' data: blob: ${supabaseHost} https://*.supabase.co`,
              `media-src 'self' blob: ${supabaseHost} https://*.supabase.co`,
              "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://accounts.google.com https://*.zoho.in https://*.arattai.in https://fcm.googleapis.com https://fcmregistrations.googleapis.com https://web.push.apple.com",
              "font-src 'self' data:",
              "worker-src 'self'",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join("; "),
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
