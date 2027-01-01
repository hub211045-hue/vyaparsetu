import React from "react";
import { Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";

const BADGE_STYLES: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  QUOTED: "bg-sky-50 text-sky-800 border-sky-200",
  ACCEPTED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  PROCESSING: "bg-indigo-50 text-indigo-800 border-indigo-200",
  DISPATCHED: "bg-blue-50 text-blue-800 border-blue-200",
  DELIVERED: "bg-emerald-100 text-emerald-900 border-emerald-300",
  CONVERTED: "bg-emerald-100 text-emerald-900 border-emerald-300",
  VERIFIED: "bg-emerald-100 text-emerald-900 border-emerald-300",
  CREDITED: "bg-emerald-100 text-emerald-900 border-emerald-300",
  ACTIVE: "bg-emerald-100 text-emerald-900 border-emerald-300",
  FRESH: "bg-emerald-50 text-emerald-800 border-emerald-200",
  WATCH: "bg-sky-50 text-sky-800 border-sky-200",
  EXPIRING_SOON: "bg-amber-100 text-amber-900 border-amber-300",
  EXPIRED: "bg-rose-100 text-rose-900 border-rose-300",
  NO_EXPIRY: "bg-slate-100 text-slate-600 border-slate-200",
  SALES_REP: "bg-indigo-50 text-indigo-800 border-indigo-200",
  DAMAGED: "bg-rose-50 text-rose-800 border-rose-200",
  SHORT_DELIVERY: "bg-amber-50 text-amber-800 border-amber-200",
  WRONG_ITEM: "bg-amber-50 text-amber-800 border-amber-200",
  QUALITY_ISSUE: "bg-rose-50 text-rose-800 border-rose-200",
  OTHER: "bg-slate-100 text-slate-700 border-slate-200",
  PAID: "bg-emerald-100 text-emerald-900 border-emerald-300",
  PARTIAL: "bg-amber-50 text-amber-800 border-amber-200",
  UNPAID: "bg-rose-50 text-rose-800 border-rose-200",
  REJECTED: "bg-rose-50 text-rose-800 border-rose-200",
  CANCELLED: "bg-slate-100 text-slate-700 border-slate-300",
  SUSPENDED: "bg-rose-100 text-rose-900 border-rose-300",
  BLOCKED: "bg-rose-100 text-rose-900 border-rose-300",
  COMPLETED: "bg-emerald-100 text-emerald-900 border-emerald-300",
  SCHEDULED: "bg-sky-50 text-sky-800 border-sky-200",
  FOLLOW_UP_NEEDED: "bg-amber-50 text-amber-800 border-amber-200",
  MISSED: "bg-rose-50 text-rose-800 border-rose-200",
  OPEN: "bg-amber-50 text-amber-800 border-amber-200",
  IN_REVIEW: "bg-sky-50 text-sky-800 border-sky-200",
  RESOLVED: "bg-emerald-100 text-emerald-900 border-emerald-300",
  DISMISSED: "bg-slate-100 text-slate-700 border-slate-300",
  NEW_ARRIVAL: "bg-amber-100 text-amber-900 border-amber-300",
  DISCOUNT: "bg-emerald-50 text-emerald-800 border-emerald-200",
  BULK_DEAL: "bg-indigo-50 text-indigo-800 border-indigo-200",
  ANNOUNCEMENT: "bg-slate-100 text-slate-700 border-slate-300",
};

export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const key = status.toUpperCase();
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide",
        BADGE_STYLES[key] || "bg-slate-100 text-slate-700 border-slate-200",
        className
      )}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-[20px] border border-black/[0.08] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.03)] transition-shadow duration-200 hover:shadow-[0_10px_28px_rgba(0,0,0,0.06)]",
        className
      )}
    >
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  tone?: "default" | "emerald" | "amber" | "rose";
}) {
  const toneClasses = {
    default: "bg-[#f5f5f7] text-[#1d1d1f]",
    emerald: "bg-[#0071e3]/10 text-[#0071e3]",
    amber: "bg-amber-50 text-amber-700",
    rose: "bg-rose-50 text-rose-700",
  }[tone];

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6e6e73]">
            {label}
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-[#1d1d1f] tabular-nums">
            {value}
          </p>
          {hint && <p className="mt-1 text-xs text-[#86868b]">{hint}</p>}
        </div>
        {icon && (
          <div className={cn("rounded-xl p-2.5 shrink-0", toneClasses)}>
            {icon}
          </div>
        )}
      </div>
    </Card>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="p-10 text-center flex flex-col items-center justify-center">
      {icon && (
        <div className="mb-3 rounded-2xl bg-[#0071e3]/10 p-3.5 text-[#0071e3]">
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-[#1d1d1f]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#6e6e73]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}

export function LoadingState({ label = "Loading records..." }: { label?: string }) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 text-[#6e6e73]">
      <Loader2 className="h-6 w-6 animate-spin text-[#0071e3]" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-2xl",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-3 sm:p-4 backdrop-blur-xs overflow-y-auto">
      <div
        className={cn(
          "vs-modal-transition relative w-full rounded-[22px] border border-black/[0.08] bg-white/95 backdrop-blur-2xl shadow-[0_32px_90px_rgba(0,0,0,0.24)] my-auto max-h-[92vh] overflow-y-auto",
          maxWidth
        )}
      >
        <div className="no-print sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-100 bg-white/95 px-5 py-4 backdrop-blur-xs">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export const INPUT_CLASS =
  "w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1d1d1f] placeholder:text-[#86868b] focus:border-[#0071e3] focus:ring-3 focus:ring-[#0071e3]/15 focus:outline-hidden transition-colors";

export const TEXTAREA_CLASS =
  "w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1d1d1f] placeholder:text-[#86868b] focus:border-[#0071e3] focus:ring-3 focus:ring-[#0071e3]/15 focus:outline-hidden transition-colors";

export const SELECT_CLASS =
  "w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:ring-3 focus:ring-[#0071e3]/15 focus:outline-hidden transition-colors";

export function FormField({
  label,
  hint,
  rightAction,
  className,
  children,
}: {
  label: string;
  hint?: string;
  rightAction?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-slate-700">
          {label}
        </label>
        {rightAction}
      </div>
      {children}
      {hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}

