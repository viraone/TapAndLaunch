import type { NextConfig } from "next";

// Optional, for trying the local site on a phone over Wi-Fi (see `npm run dev:phone`).
const devOrigins = process.env.DEV_ORIGINS?.split(",").filter(Boolean);

// Sign-in and dashboard pages may be shown in a frame only by this site itself, so another site cannot frame them to
// trick a click. Published apps are left frameable: the builder previews them in a frame.
const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost:3000";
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
