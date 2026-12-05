"use client";

import { BrandLockup, BrandMark } from "@/components/brand/Logo";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  Banknote,
  Bike,
  HandCoins,
  LayoutDashboard,
  Lock,
  Menu,
  Moon,
  Plus,
  Receipt,
  Settings,
  Sun,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { QuickRecetteModal } from "@/components/recettes/QuickRecetteModal";
import { SyncStatusIndicator } from "@/components/layout/SyncStatusIndicator";
import { useTheme } from "@/components/layout/ThemeProvider";
import { PWAInstallButton } from "@/components/shared/PWAInstallButton";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { setSessionUnlockedFlag } from "@/src/lib/auth-client";
import { useAppSettings } from "@/src/lib/hooks/useFleetData";
import { usePendingVersements } from "@/src/lib/hooks/usePendingVersements";

const NAV_ITEMS = [
  { href: "/", label: "Tableau de bord", shortLabel: "Accueil", icon: LayoutDashboard },
  { href: "/motos", label: "Motos", shortLabel: "Motos", icon: Bike },
  { href: "/chauffeurs", label: "Chauffeurs", shortLabel: "Chauffeurs", icon: Users },
  { href: "/recettes", label: "Recettes", shortLabel: "Recettes", icon: Banknote },
  { href: "/depenses", label: "Dépenses", shortLabel: "Dépenses", icon: Receipt },
  { href: "/pannes", label: "Pannes", shortLabel: "Pannes", icon: AlertTriangle },
  { href: "/versements", label: "Versements à valider", shortLabel: "Versements", icon: HandCoins },
  { href: "/parametres", label: "Paramètres", shortLabel: "Réglages", icon: Settings },
];

const MOBILE_PRIMARY_TABS = [
  NAV_ITEMS[0],
  NAV_ITEMS[1],
  NAV_ITEMS[3],
  NAV_ITEMS[5],
];

function getPageTitle(pathname: string): string {
  if (pathname === "/") return "Tableau de bord";
  if (pathname.startsWith("/motos")) return "Motos";
  if (pathname.startsWith("/chauffeurs")) return "Chauffeurs";
  if (pathname.startsWith("/recettes")) return "Recettes";
  if (pathname.startsWith("/depenses")) return "Dépenses";
  if (pathname.startsWith("/pannes")) return "Pannes & maintenance";
  if (pathname.startsWith("/versements")) return "Versements à valider";
  if (pathname.startsWith("/parametres")) return "Paramètres";
  return "FIAT LUX services";
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const settings = useAppSettings();
  const { theme, toggleTheme } = useTheme();
  const [quickRecetteOpen, setQuickRecetteOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { pending } = usePendingVersements();

  const pageTitle = getPageTitle(pathname);

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-200 dark:lg:border-slate-800 lg:bg-white dark:lg:bg-slate-900 lg:sticky lg:top-0 lg:h-dvh">
        <div className="flex h-16 items-center px-5 border-b border-slate-200 dark:border-slate-800">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap"
          >
            <BrandLockup />
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden" aria-label="Navigation principale">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap",
                  active
                    ? "bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                {item.href === "/versements" && pending > 0 && (
                  <span
                    className="ml-auto inline-flex min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white"
                    aria-label={`${pending} versement${pending > 1 ? "s" : ""} à valider`}
                  >
                    {pending}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 dark:border-slate-800 p-3 space-y-2">
          <SyncStatusIndicator />
          <PWAInstallButton compact variant="outline" />
          <div className="flex items-center gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="flex-1 justify-start"
              onClick={toggleTheme}
              aria-label="Basculer le thème clair ou sombre"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-4 w-4" />
                  <span>Mode clair</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4" />
                  <span>Mode sombre</span>
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setSessionUnlockedFlag(false)}
              title="Verrouiller l'application"
              aria-label="Verrouiller l'application"
            >
              <Lock className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Top Header (3-zone contract) */}
        <header className="hidden lg:flex h-16 items-center justify-between gap-8 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 px-6 sticky top-0 z-30">
          <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0">
            {pageTitle}
          </h1>

          <div className="flex-1" />

          <Button
            type="button"
            onClick={() => setQuickRecetteOpen(true)}
            className="whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Ajouter une recette</span>
          </Button>
        </header>

        {/* Mobile Compact Sticky Top Bar (48px height <= 6% viewport) */}
        <header className="lg:hidden sticky top-0 z-30 flex h-12 items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/"
              className="flex h-8 shrink-0 items-center justify-center"
              aria-label="Accueil FIAT LUX services"
            >
              <BrandMark className="h-8 w-auto" />
            </Link>
            <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">
              {pageTitle}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <SyncStatusIndicator compact />
            <Button
              type="button"
              size="sm"
              onClick={() => setQuickRecetteOpen(true)}
              className="min-h-[36px] px-3"
            >
              <Plus className="h-4 w-4" />
              <span>Recette</span>
            </Button>
          </div>
        </header>

        {/* Main Viewport Content */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-24 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (56px height) */}
      <nav
        aria-label="Navigation mobile"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-14 items-center">
          {MOBILE_PRIMARY_TABS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
                  active
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-slate-500 dark:text-slate-400"
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="truncate max-w-[68px]">{item.shortLabel}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={cn(
              "flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer",
              pathname.startsWith("/chauffeurs") ||
                pathname.startsWith("/depenses") ||
                pathname.startsWith("/versements") ||
                pathname.startsWith("/parametres")
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-slate-500 dark:text-slate-400"
            )}
          >
            <span className="relative">
              <Menu className="h-5 w-5" aria-hidden="true" />
              {pending > 0 && (
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-600" />
              )}
            </span>
            <span>Plus</span>
          </button>
        </div>
      </nav>

      {/* Mobile Drawer Menu ("Plus") */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>FIAT LUX services</SheetTitle>
          </SheetHeader>
          <SheetBody className="space-y-4">
            <div className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex min-h-[48px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-base font-medium transition-colors",
                      active
                        ? "bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                        : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span>{item.label}</span>
                {item.href === "/versements" && pending > 0 && (
                  <span
                    className="ml-auto inline-flex min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white"
                    aria-label={`${pending} versement${pending > 1 ? "s" : ""} à valider`}
                  >
                    {pending}
                  </span>
                )}
                  </Link>
                );
              })}
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
              <SyncStatusIndicator />
              <PWAInstallButton variant="outline" />
              <div className="grid grid-cols-2 gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={toggleTheme}
                >
                  {theme === "dark" ? (
                    <>
                      <Sun className="h-4 w-4" />
                      <span>Mode clair</span>
                    </>
                  ) : (
                    <>
                      <Moon className="h-4 w-4" />
                      <span>Mode sombre</span>
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setSessionUnlockedFlag(false);
                  }}
                >
                  <Lock className="h-4 w-4" />
                  <span>Verrouiller</span>
                </Button>
              </div>
            </div>
          </SheetBody>
        </SheetContent>
      </Sheet>

      <QuickRecetteModal
        open={quickRecetteOpen}
        onOpenChange={setQuickRecetteOpen}
      />
    </div>
  );
}
