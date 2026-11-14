/* eslint-disable @next/next/no-img-element */
import { cn } from "@/lib/utils";

const NAME = "FIAT LUX services";

/** Symbole seul (hexagone + cube). Noir en mode clair, blanc en mode sombre. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <>
      <img
        src="/brand/mark-black.png"
        alt={NAME}
        width={582}
        height={511}
        className={cn("block dark:hidden select-none", className)}
        draggable={false}
      />
      <img
        src="/brand/mark-white.png"
        alt=""
        aria-hidden="true"
        width={582}
        height={511}
        className={cn("hidden dark:block select-none", className)}
        draggable={false}
      />
    </>
  );
}

/** Logo complet (symbole + FIAT LUX services). Noir en mode clair, blanc en mode sombre. */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <>
      <img
        src="/brand/logo-black.png"
        alt={NAME}
        width={801}
        height={691}
        className={cn("block dark:hidden select-none", className)}
        draggable={false}
      />
      <img
        src="/brand/logo-white.png"
        alt=""
        aria-hidden="true"
        width={801}
        height={691}
        className={cn("hidden dark:block select-none", className)}
        draggable={false}
      />
    </>
  );
}

/** Symbole + nom sur deux lignes, pour la barre latérale. */
export function BrandLockup({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-3", className)}>
      <BrandMark className="h-10 w-auto shrink-0" />
      <span className="flex flex-col leading-none">
        <span className="text-[17px] font-extrabold tracking-tight text-slate-900 dark:text-white">
          FIAT LUX
        </span>
        <span className="mt-1 text-[13px] font-light tracking-wide text-slate-600 dark:text-slate-300">
          services
        </span>
      </span>
    </span>
  );
}
