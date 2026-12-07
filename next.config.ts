import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
