"use client";

import { AlertCircle, BookOpen, ShieldCheck } from "lucide-react";
import type { FirstAidData } from "@/lib/assess";

interface FirstAidStepsProps {
  firstAid: FirstAidData | null;
  loading: boolean;
}

export function FirstAidSteps({ firstAid, loading }: FirstAidStepsProps) {
  if (loading && !firstAid) {
    return (
      <section className="animate-fade-up rounded-[2rem] border border-[#2D3B42]/10 bg-white p-6 shadow-sm sm:p-7">
        <div className="flex items-center gap-2.5 text-[#EF4623]">
          <BookOpen className="h-5 w-5 animate-pulse" aria-hidden="true" />
          <h2 className="font-serif text-3xl tracking-tight text-[#2D3B42]">
            First-Aid Guidance
          </h2>
        </div>
        <p className="mt-3 text-base text-[#2D3B42]/70">
          Retrieving evidence-grounded first-aid instructions from knowledge base...
        </p>
      </section>
    );
  }

  if (!firstAid) return null;

  const hasSteps = firstAid.steps && firstAid.steps.length > 0;

  return (
    <section className="animate-fade-up rounded-[2rem] border border-[#2D3B42]/10 bg-white p-6 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2D3B42]/10 pb-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-[#EF4623]" aria-hidden="true" />
          <h2 className="font-serif text-3xl tracking-tight text-[#2D3B42]">
            Safe <span className="italic text-[#EF4623]">First-Aid</span> Guidance
          </h2>
        </div>
        <span className="rounded-[30px] bg-[#FDF1EE] px-3.5 py-1 text-xs font-semibold text-[#2D3B42]">
          DRAFT – REQUIRES CLINICAL REVIEW
        </span>
      </div>

      {hasSteps ? (
        <ol className="mt-5 space-y-3">
          {firstAid.steps.map((step, index) => (
            <li
              key={`${index}-${step.slice(0, 24)}`}
              className="flex items-start gap-3.5 rounded-3xl bg-[#FDF1EE]/75 p-4 text-[17px] leading-relaxed text-[#2D3B42]"
            >
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EF4623] text-xs font-bold text-white shadow-sm shadow-[#EF4623]/20">
                {index + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      ) : (
        <div className="mt-5 flex items-start gap-3 rounded-3xl border border-amber-200 bg-[#FDF1EE] p-4 text-base text-[#2D3B42]">
          <AlertCircle className="mt-1 h-5 w-5 shrink-0 text-[#EF4623]" aria-hidden="true" />
          <p>
            {firstAid.unavailable_reason ||
              "Reliable first-aid guidance for these specific symptoms is unavailable in the local knowledge base. Seek professional medical assistance or call 112."}
          </p>
        </div>
      )}

      {firstAid.warnings && firstAid.warnings.length > 0 && (
        <div className="mt-5 rounded-3xl border border-red-200 bg-[#FDF1EE] p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-red-800">
            What to Avoid
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-base text-[#2D3B42]">
            {firstAid.warnings.map((warning, idx) => (
              <li key={`${idx}-${warning.slice(0, 20)}`}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {firstAid.sources && firstAid.sources.length > 0 && (
        <div className="mt-5 border-t border-[#2D3B42]/10 pt-4">
          <p className="text-xs font-bold uppercase tracking-wider text-[#2D3B42]/60">
            Retrieved Knowledge Sources
          </p>
          <ul className="mt-2 space-y-1.5">
            {firstAid.sources.map((src, idx) => (
              <li
                key={`${src.document}-${idx}`}
                className="text-sm text-[#2D3B42]/80"
              >
                <span className="font-semibold text-[#2D3B42]">{src.title}</span>{" "}
                — <code className="rounded-lg bg-[#FDF1EE] px-2 py-0.5 text-xs">{src.document}</code>
                {src.section ? ` (${src.section})` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
