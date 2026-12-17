"use client";

import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from "lucide-react";
import type { UrgencyData, UrgencyLevel } from "@/lib/assess";

interface UrgencyBannerProps {
  urgency: UrgencyData;
}

const LEVEL_STYLES: Record<
  UrgencyLevel,
  {
    label: string;
    container: string;
    badge: string;
    titleColor: string;
    Icon: typeof ShieldAlert;
  }
> = {
  critical: {
    label: "CRITICAL EMERGENCY",
    container: "border-red-500 bg-red-50",
    badge: "bg-red-600 text-white",
    titleColor: "text-red-900",
    Icon: ShieldAlert,
  },
  urgent: {
    label: "URGENT CARE NEEDED",
    container: "border-orange-500 bg-orange-50",
    badge: "bg-orange-600 text-white",
    titleColor: "text-orange-900",
    Icon: AlertTriangle,
  },
  moderate: {
    label: "MODERATE ATTENTION",
    container: "border-yellow-500 bg-yellow-50",
    badge: "bg-yellow-500 text-slate-950",
    titleColor: "text-yellow-950",
    Icon: Info,
  },
  mild: {
    label: "MILD / MONITOR",
    container: "border-emerald-500 bg-emerald-50",
    badge: "bg-emerald-600 text-white",
    titleColor: "text-emerald-950",
    Icon: CheckCircle2,
  },
};

export function UrgencyBanner({ urgency }: UrgencyBannerProps) {
  const style = LEVEL_STYLES[urgency.level] ?? LEVEL_STYLES.moderate;
  const Icon = style.Icon;

  return (
    <section
      role="status"
      aria-live="assertive"
      className={`rounded-2xl border-2 p-5 shadow-sm ${style.container}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Icon className={`h-7 w-7 shrink-0 ${style.titleColor}`} aria-hidden="true" />
          <div>
            <span
              className={`inline-block rounded-md px-2.5 py-1 text-xs font-extrabold tracking-wide uppercase ${style.badge}`}
            >
              {style.label}
            </span>
            <p className={`mt-1.5 text-base font-bold ${style.titleColor}`}>
              {urgency.message}
            </p>
          </div>
        </div>

        {urgency.level === "critical" && (
          <a
            href="tel:112"
            className="inline-flex items-center justify-center rounded-xl bg-red-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-red-700"
          >
            Call 112 Now
          </a>
        )}
      </div>

      {urgency.red_flags && urgency.red_flags.length > 0 && (
        <div className="mt-4 rounded-xl bg-white/80 p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-red-800">
            Detected Warning Signs
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {urgency.red_flags.map((flag) => (
              <li
                key={flag}
                className="rounded-full border border-red-300 bg-red-100 px-3 py-1 text-xs font-semibold text-red-900"
              >
                {flag}
              </li>
            ))}
          </ul>
        </div>
      )}

      {urgency.uncertainty && (
        <p className="mt-3 text-xs leading-relaxed text-slate-700">
          <span className="font-semibold">Uncertainty & Safety Note:</span>{" "}
          {urgency.uncertainty}
        </p>
      )}
    </section>
  );
}
