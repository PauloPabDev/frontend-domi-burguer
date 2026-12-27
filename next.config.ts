import type { NextConfig } from "next";
import { randomUUID } from "node:crypto";
import withSerwistInit from "@serwist/next";
import { APP_SHELLS, shellUrl } from "./src/lib/appShells";

// Páginas que el service worker guarda para abrir la app sin internet. Se suman a los scripts y a
// `public/`, que ya se guardaban (`additionalPrecacheEntries` los reemplazaría). La revisión cambia en
// cada compilación porque el HTML apunta a los scripts de esa compilación.
const buildRevision = randomUUID();
const offlinePages = ["/offline", ...APP_SHELLS.map(shellUrl)].map((url) => ({
  url,
  revision: buildRevision,
  size: 0,
}));

const withSerwist = withSerwistInit({
  swSrc: "src/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV !== "production",
  manifestTransforms: [(entries) => ({ manifest: [...entries, ...offlinePages], warnings: [] })],
});

const nextConfig: NextConfig = {
  compress: true,

  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'i.pravatar.cc' },
    ],
  },

  // Optimizar paquetes externos (tree-shaking agresivo)
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "@heroui/system",
      "@heroui/theme",
      "@heroui/toast",
      "framer-motion",
      "react-phone-number-input",
    ],
  },

  // Desactivar source maps en producción
  productionBrowserSourceMaps: false,
};

export default withSerwist(nextConfig);
