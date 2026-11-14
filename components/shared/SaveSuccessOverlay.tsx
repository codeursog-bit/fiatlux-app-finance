"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";

export function SaveSuccessOverlay({
  visible,
  label = "Enregistré",
}: {
  visible: boolean;
  label?: string;
}) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/20 backdrop-blur-[1px]"
          aria-live="polite"
        >
          <motion.div
            initial={{ scale: 0.86, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.92, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 26 }}
            className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-white dark:bg-slate-900 px-5 py-3.5 shadow-xl"
          >
            <motion.span
              initial={{ scale: 0.5 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.04, type: "spring", stiffness: 420, damping: 20 }}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
            >
              <Check className="h-4 w-4 stroke-[2.75]" />
            </motion.span>
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {label}
            </span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
