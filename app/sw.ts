import { defaultCache } from "@serwist/next/worker";
import {
  NetworkFirst,
  NetworkOnly,
  type PrecacheEntry,
  type RuntimeCaching,
  Serwist,
  type SerwistGlobalConfig,
} from "serwist";

type SwSelf = SerwistGlobalConfig & {
  __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  addEventListener: (type: string, listener: (event: unknown) => void) => void;
};

declare const self: SwSelf;

const customRuntimeCaching: RuntimeCaching[] = [
  {
    matcher: ({ url }) => url.pathname.startsWith("/api/"),
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ request, url }) =>
      request.mode === "navigate" && !url.pathname.startsWith("/api/"),
    handler: new NetworkFirst({
      cacheName: "motoparc-pages",
      networkTimeoutSeconds: 3,
    }),
  },
  ...defaultCache,
];

const serwist = new Serwist({
  // Les pages de l'application (et leur version) sont déclarées dans next.config.ts :
  // leur révision change à chaque build, donc jamais de pages périmées après une mise à jour.
  precacheEntries: self.__SW_MANIFEST,
  // /motos/fiche?id=… et /chauffeurs/fiche?id=… utilisent la même page en cache
  precacheOptions: { ignoreURLParametersMatching: [/^id$/, /^utm_/, /^fbclid$/] },
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: customRuntimeCaching,
  fallbacks: {
    entries: [
      {
        url: "/",
        matcher({ request }) {
          return request.destination === "document";
        },
      },
    ],
  },
});

serwist.addEventListeners();
