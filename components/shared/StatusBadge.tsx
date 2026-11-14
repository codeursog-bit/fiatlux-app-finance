import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  Wrench,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  MOTO_STATUT_LABELS,
  PANNE_STATUT_LABELS,
  type MotoStatut,
  type PanneStatut,
} from "@/src/lib/types";

type StatusKind =
  | MotoStatut
  | PanneStatut
  | "actif"
  | "inactif";

const CONFIG: Record<
  StatusKind,
  {
    label: string;
    icon: typeof CheckCircle2;
    classes: string;
  }
> = {
  en_service: {
    label: MOTO_STATUT_LABELS.en_service,
    icon: CheckCircle2,
    classes:
      "border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400",
  },
  en_panne: {
    label: MOTO_STATUT_LABELS.en_panne,
    icon: AlertTriangle,
    classes:
      "border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/40 text-red-700 dark:text-red-400",
  },
  en_maintenance: {
    label: MOTO_STATUT_LABELS.en_maintenance,
    icon: Wrench,
    classes:
      "border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400",
  },
  vendue: {
    label: MOTO_STATUT_LABELS.vendue,
    icon: Archive,
    classes:
      "border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400",
  },
  ouverte: {
    label: PANNE_STATUT_LABELS.ouverte,
    icon: AlertTriangle,
    classes:
      "border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/40 text-red-700 dark:text-red-400",
  },
  en_reparation: {
    label: PANNE_STATUT_LABELS.en_reparation,
    icon: Clock,
    classes:
      "border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400",
  },
  resolue: {
    label: PANNE_STATUT_LABELS.resolue,
    icon: CheckCircle2,
    classes:
      "border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400",
  },
  actif: {
    label: "Actif",
    icon: CheckCircle2,
    classes:
      "border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400",
  },
  inactif: {
    label: "Inactif",
    icon: XCircle,
    classes:
      "border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400",
  },
};

export function StatusBadge({
  status,
  className,
}: {
  status: StatusKind;
  className?: string;
}) {
  const cfg = CONFIG[status];
  const Icon = cfg.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium",
        cfg.classes,
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
