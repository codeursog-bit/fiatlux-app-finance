import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";

/** Pages de l'application mises en cache pour le démarrage hors ligne. */
const APP_SHELL_ROUTES = [
  "/",
  "/motos",
  "/motos/fiche",
  "/chauffeurs",
  "/chauffeurs/fiche",
  "/recettes",
  "/depenses",
  "/pannes",
  "/parametres",
  "/connexion",
];

// Nouvelle révision à chaque build : le cache hors ligne est renouvelé à chaque mise à jour.
const BUILD_REVISION = `${Date.now()}`;

function listPublicFiles(dir: string, base = ""): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const rel = path.posix.join(base, entry.name);
    if (entry.isDirectory()) return listPublicFiles(path.join(dir, entry.name), rel);
    if (/^(sw\.js|swe-worker-.*\.js)(\.map)?$/.test(entry.name)) return [];
    return [rel];
  });
}

const publicDir = path.join(process.cwd(), "public");

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  cacheOnNavigation: true,
  reloadOnOnline: false,
  disable: process.env.NODE_ENV === "development",
  additionalPrecacheEntries: [
    ...APP_SHELL_ROUTES.map((url) => ({ url, revision: BUILD_REVISION })),
    ...listPublicFiles(publicDir).map((file) => ({
      url: `/${file}`,
      revision: BUILD_REVISION,
    })),
  ],
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  transpilePackages: ["motion"],
};

export default withSerwist(nextConfig);
