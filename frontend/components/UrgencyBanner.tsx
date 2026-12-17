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
    container: "border-red-500 bg-[#FDF1EE]",
    badge: "bg-red-600 text-white",
    titleColor: "text-red-900",
    Icon: ShieldAlert,
  },
  urgent: {
    label: "URGENT CARE NEEDED",
    container: "border-orange-500 bg-orange-50/90",
    badge: "bg-orange-600 text-white",
    titleColor: "text-orange-950",
    Icon: AlertTriangle,
  },
  moderate: {
    label: "MODERATE ATTENTION",
    container: "border-amber-500 bg-amber-50/90",
    badge: "bg-amber-400 text-[#2D3B42]",
    titleColor: "text-[#2D3B42]",
    Icon: Info,
  },
  mild: {
    label: "MILD / MONITOR",
    container: "border-emerald-500 bg-emerald-50/90",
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
      className={`animate-fade-up rounded-[2rem] border-2 p-6 shadow-sm sm:p-7 ${style.container}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <Icon
            className={`mt-1 h-7 w-7 shrink-0 ${style.titleColor}`}
            aria-hidden="true"
          />
          <div>
            <span
              className={`inline-block rounded-[30px] px-3.5 py-1 text-xs font-bold tracking-wider uppercase ${style.badge}`}
            >
              {style.label}
            </span>
            <p className={`mt-2 text-lg font-bold leading-snug ${style.titleColor}`}>
              {urgency.message}
            </p>
          </div>
        </div>

        {urgency.level === "critical" && (
          <a
            href="tel:112"
            className="inline-flex items-center justify-center rounded-[30px] bg-[#EF4623] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#EF4623]/20 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:bg-[#d83a19]"
          >
            Call 112 Now
          </a>
        )}
      </div>

      {urgency.red_flags && urgency.red_flags.length > 0 && (
        <div className="mt-5 rounded-3xl border border-red-200 bg-white/85 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-red-800">
            Detected Warning Signs
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {urgency.red_flags.map((flag) => (
              <li
                key={flag}
                className="rounded-[30px] border border-red-200 bg-[#FDF1EE] px-3.5 py-1 text-xs font-semibold text-red-900"
              >
                {flag}
              </li>
            ))}
          </ul>
        </div>
      )}

      {urgency.uncertainty && (
        <p className="mt-4 text-sm leading-relaxed text-[#2D3B42]/85">
          <span className="font-semibold text-[#2D3B42]">
            Uncertainty &amp; Safety Note:
          </span>{" "}
          {urgency.uncertainty}
        </p>
      )}
    </section>
  );
}
