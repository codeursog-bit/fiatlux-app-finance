"use client";

import { useState } from "react";
import { Download, Share, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePWAInstall } from "@/src/lib/hooks/usePWAInstall";

export function PWAInstallButton({
  variant = "outline",
  compact = false,
}: {
  variant?: "default" | "outline" | "secondary" | "ghost";
  compact?: boolean;
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <Button
        type="button"
        variant={variant}
        size={compact ? "sm" : "default"}
        onClick={() => void install()}
        className={compact ? "w-full justify-start" : ""}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Installer l&apos;application</span>
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          type="button"
          variant={variant}
          size={compact ? "sm" : "default"}
          onClick={() => setShowIOSGuide(true)}
          className={compact ? "w-full justify-start" : ""}
        >
          <Smartphone className="h-4 w-4 shrink-0" />
          <span>Installer sur iPhone</span>
        </Button>

        <Dialog open={showIOSGuide} onOpenChange={setShowIOSGuide}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Installer FIAT LUX services sur iPhone / iPad</DialogTitle>
              <DialogDescription>
                L&apos;installation permet d&apos;utiliser l&apos;application en plein écran, même sans connexion internet.
              </DialogDescription>
            </DialogHeader>
            <ol className="mt-3 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-2.5">
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  1.
                </span>
                <span>
                  Ouvrez cette page dans <strong>Safari</strong> puis touchez le bouton{" "}
                  <Share className="inline h-4 w-4 mx-0.5" /> <strong>Partager</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  2.
                </span>
                <span>
                  Faites défiler et sélectionnez{" "}
                  <strong>Sur l&apos;écran d&apos;accueil</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  3.
                </span>
                <span>
                  Touchez <strong>Ajouter</strong> en haut à droite.
                </span>
              </li>
            </ol>
            <DialogFooter>
              <Button type="button" onClick={() => setShowIOSGuide(false)}>
                Compris
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return null;
}
