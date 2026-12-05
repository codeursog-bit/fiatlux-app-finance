import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import "./globals.css";

// Polices chargées par le navigateur (pas de téléchargement pendant le build). Hors ligne : polices système.
const FONT_VARS = {
  "--font-display": '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  "--font-sans": '"DM Sans", ui-sans-serif, system-ui, sans-serif',
  "--font-mono": '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
} as React.CSSProperties;

const GOOGLE_FONTS_URL =
  "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#090d16" },
  ],
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "FIAT LUX services — Gestion de flotte & rentabilité",
  description:
    "Application de gestion financière et opérationnelle de flotte de motos, 100 % hors ligne et synchronisée.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "FIAT LUX",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "FIAT LUX services — Gestion de flotte & rentabilité",
    description:
      "Application de gestion financière et opérationnelle de flotte de motos, 100 % hors ligne et synchronisée.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="fr"
      style={FONT_VARS}
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={GOOGLE_FONTS_URL} />
        {/* Applique le thème choisi (ou celui de l'appareil) avant l'affichage : pas de flash */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('motoparc_theme');var d=t?t==='dark':!window.matchMedia('(prefers-color-scheme: light)').matches;document.documentElement.classList.toggle('dark',d);}catch(e){}})();",
          }}
        />
      </head>
      <body className="antialiased" suppressHydrationWarning>
        <ThemeProvider>
          <AuthGuard>{children}</AuthGuard>
          <Toaster position="top-right" richColors closeButton />
        </ThemeProvider>
      </body>
    </html>
  );
}