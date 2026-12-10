import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // got-scraping is ESM + native TLS impersonation - keep it external.
  serverExternalPackages: ["got-scraping", "got", "http2-wrapper"],
  // Dynamic fs reads (job videos, local packs) otherwise trace the whole
  // project into the Netlify function - tmp + style-refs made a 5GB zip.
  outputFileTracingExcludes: {
    "/*": [
      "./tmp/**/*",
      "./public/style-refs/**/*",
      "./.env",
      "./.env.*",
      "./.git/**/*",
      "./.netlify/**/*",
    ],
  },
  // A lockfile in the home directory was making Turbopack treat ~ as the
  // workspace root, so the first page compile never finished.
  turbopack: {
    root: path.join(__dirname),
  },
  experimental: {
    viewTransition: true,
    // Desktop is an iCloud file-provider folder. Turbopack's on-disk cache
    // gets evicted, then the next dev start hangs forever in ftruncate.
    turbopackFileSystemCacheForDev: false,
    // Editing tool video uploads (cap ~250MB in /api/editing/analyze).
    serverActions: {
      bodySizeLimit: "260mb",
    },
  },
};

export default nextConfig;
