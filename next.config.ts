import type { NextConfig } from "next";

// Optional, for trying the local site on a phone over Wi-Fi (see `npm run dev:phone`).
const devOrigins = process.env.DEV_ORIGINS?.split(",").filter(Boolean);

const nextConfig: NextConfig = {
  ...(devOrigins?.length ? { allowedDevOrigins: devOrigins } : {}),
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  // Set only by scripts/deploy-vps.sh: a self-contained build for the Vultr server. Vercel builds leave it unset.
  ...(process.env.NEXT_OUTPUT_STANDALONE ? { output: "standalone" as const } : {}),
  // The "check my site" audit engine is ESM and uses node:dns; keep it out of the bundle and require it at runtime.
  serverExternalPackages: ["seositetuneup"],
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
