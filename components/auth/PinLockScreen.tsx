"use client";

import { BrandMark } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Delete, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { unlockWithPin } from "@/src/lib/auth-client";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

export function PinLockScreen({
  ownerName,
  onUnlocked,
}: {
  ownerName: string;
  onUnlocked: () => void;
}) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [checking, setChecking] = useState(false);

  const submitPin = async (candidate: string) => {
    if (candidate.length < 4 || checking) return;
    setChecking(true);
    setError(null);
    const res = await unlockWithPin(candidate);
    setChecking(false);
    if (res.ok) {
      onUnlocked();
    } else {
      setError(res.error ?? "Code PIN incorrect.");
      setPin("");
      setShakeKey((k) => k + 1);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= "0" && e.key <= "9") {
        setPin((prev) => (prev.length < 6 ? prev + e.key : prev));
        setError(null);
      } else if (e.key === "Backspace") {
        setPin((prev) => prev.slice(0, -1));
      } else if (e.key === "Enter" && pin.length >= 4) {
        void submitPin(pin);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin, checking]);

  const handleDigit = (d: string) => {
    if (d === "") return;
    if (d === "del") {
      setPin((prev) => prev.slice(0, -1));
      setError(null);
      return;
    }
    if (pin.length >= 6) return;
    const next = pin + d;
    setPin(next);
    setError(null);
  };

  return (
    <div className="relative min-h-dvh flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 py-8">
      <ThemeToggle className="absolute right-4 top-4" />
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col items-center text-center">
          <BrandMark className="h-16 w-auto" />
          <h1 className="mt-4 flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            <Lock className="h-5 w-5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            Application verrouillée
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Bonjour {ownerName}. Entrez votre code PIN (4 à 6 chiffres).
          </p>
        </div>

        <motion.div
          key={shakeKey}
          animate={error ? { x: [0, -8, 8, -6, 6, 0] } : undefined}
          transition={{ duration: 0.3 }}
          className="mt-6 flex items-center justify-center gap-3"
          aria-label="Saisie du code PIN"
        >
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const filled = idx < pin.length;
            const optional = idx >= 4 && !filled;
            return (
              <div
                key={idx}
                className={`h-3.5 w-3.5 rounded-full border transition-all ${
                  filled
                    ? "scale-110 border-emerald-600 bg-emerald-600 dark:border-emerald-400 dark:bg-emerald-400"
                    : optional
                    ? "border-dashed border-slate-300 dark:border-slate-700"
                    : "border-slate-300 dark:border-slate-700 bg-transparent"
                }`}
              />
            );
          })}
        </motion.div>

        {error && (
          <p
            role="alert"
            className="mt-4 text-center text-xs font-medium text-red-600 dark:text-red-400"
          >
            {error}
          </p>
        )}

        <div className="mt-6 grid grid-cols-3 gap-3">
          {DIGITS.map((digit, index) => {
            if (digit === "") {
              return <div key={`empty-${index}`} />;
            }
            if (digit === "del") {
              return (
                <button
                  key="del"
                  type="button"
                  aria-label="Effacer un chiffre"
                  onClick={() => handleDigit("del")}
                  className="flex min-h-[56px] items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition cursor-pointer"
                >
                  <Delete className="h-5 w-5" />
                </button>
              );
            }
            return (
              <button
                key={digit}
                type="button"
                onClick={() => handleDigit(digit)}
                className="flex min-h-[56px] items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/80 active:scale-95 transition cursor-pointer"
              >
                {digit}
              </button>
            );
          })}
        </div>

        <Button
          type="button"
          className="mt-5 w-full"
          size="lg"
          disabled={pin.length < 4 || checking}
          onClick={() => void submitPin(pin)}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>{checking ? "Vérification..." : "Déverrouiller"}</span>
        </Button>

        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={() => router.push("/connexion")}
            className="min-h-[44px] px-3 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 underline-offset-4 hover:underline cursor-pointer"
          >
            PIN oublié ? Se reconnecter en ligne
          </button>
        </div>
      </div>
    </div>
  );
}
