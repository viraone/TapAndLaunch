import type { NextConfig } from "next";

// Optional, for trying the local site on a phone over Wi-Fi (see `npm run dev:phone`).
const devOrigins = process.env.DEV_ORIGINS?.split(",").filter(Boolean);

// Sign-in and dashboard pages may be shown in a frame only by this site itself, so another site cannot frame them to
// trick a click. Published apps are left frameable: the builder previews them in a frame.
const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost:3000";
// Next's host matcher compares the hostname only (the Host header has no port there).
const mainHost = new URL(`http://${rootDomain}`).hostname.replace(/\./g, "\\.");
const frameRule = {
  key: "Content-Security-Policy",
  value: `frame-ancestors 'self' ${rootDomain.includes("localhost") ? "http" : "https"}://${rootDomain}`,
};

const nextConfig: NextConfig = {
  ...(devOrigins?.length ? { allowedDevOrigins: devOrigins } : {}),
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  // Set only by scripts/deploy-vps.sh: a self-contained build for the Vultr server. Vercel builds leave it unset.
  ...(process.env.NEXT_OUTPUT_STANDALONE ? { output: "standalone" as const } : {}),
  // The "check my site" audit engine is ESM and uses node:dns; keep it out of the bundle and require it at runtime.
  serverExternalPackages: ["seositetuneup"],
  // No "X-Powered-By: Next.js" on replies.
  poweredByHeader: false,
  async redirects() {
    return [
      // The "/month" in the landing page price text got crawled as an address. Send it to the real pricing page -
      // on the main site only, because a customer app may have a page called "month".
      {
        source: "/month",
        has: [{ type: "host", value: mainHost }],
        destination: "/pricing",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        // Old Geist font addresses that Google still has from before the Next 16.5 upgrade. Serve the same font
        // this build has; without this they are stale 404s in the indexing report. (Config redirects do not run
        // for _next/static paths, so this is a rewrite.)
        {
          source: "/_next/static/immutable/media/797e433ab948586e-s.p.1v5bejj26fx9h.woff2",
          destination: "/_next/static/media/605ce01b664af129-s.p.0wgildi0cnwt9.woff2",
        },
        {
          source: "/_next/static/immutable/media/caa3a2e1cccd8315-s.p.0zr6hhvz-h9nw.woff2",
          destination: "/_next/static/media/07a39a8a4660cc7c-s.p.0r6juujl39pe6.woff2",
        },
        {
          source: "/_next/static/media/797e433ab948586e-s.p.0r6juujl39pe6.woff2",
          destination: "/_next/static/media/605ce01b664af129-s.p.0wgildi0cnwt9.woff2",
        },
      ],
    };
  },
  async headers() {
    return [
      {
        // Every reply: browsers must not guess a file's type, and other sites learn only our address, not the page a visitor came from.
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      { source: "/login", headers: [frameRule] },
      { source: "/forgot-password", headers: [frameRule] },
      { source: "/reset-password", headers: [frameRule] },
      { source: "/dashboard/:path*", headers: [frameRule] },
      { source: "/onboarding/:path*", headers: [frameRule] },
    ];
  },
  // Only our own Supabase public storage is allowed so the optimizer is not an open proxy.
  images: {
    remotePatterns: process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith("https://")
      ? [
          {
            protocol: "https" as const,
            hostname: new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname,
            pathname: "/storage/v1/object/public/**",
          },
        ]
      : [],
  },
};

export default nextConfig;
