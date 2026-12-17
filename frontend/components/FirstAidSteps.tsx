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
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 text-blue-700">
          <BookOpen className="h-5 w-5 animate-pulse" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900">
            First-Aid Guidance
          </h2>
        </div>
        <p className="mt-3 text-sm text-slate-500">
          Retrieving evidence-grounded first-aid instructions from knowledge base...
        </p>
      </section>
    );
  }

  if (!firstAid) return null;

  const hasSteps = firstAid.steps && firstAid.steps.length > 0;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-blue-700" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900">
            Safe First-Aid Guidance
          </h2>
        </div>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
          DRAFT – REQUIRES CLINICAL REVIEW
        </span>
      </div>

      {hasSteps ? (
        <ol className="mt-4 space-y-2.5">
          {firstAid.steps.map((step, index) => (
            <li
              key={`${index}-${step.slice(0, 24)}`}
              className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-800"
            >
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white">
                {index + 1}
              </span>
              <span className="leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
      ) : (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p>
            {firstAid.unavailable_reason ||
              "Reliable first-aid guidance for these specific symptoms is unavailable in the local knowledge base. Seek professional medical assistance or call 112."}
          </p>
        </div>
      )}

      {firstAid.warnings && firstAid.warnings.length > 0 && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50/70 p-3.5">
          <p className="text-xs font-bold uppercase tracking-wide text-red-800">
            What to Avoid
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-red-950">
            {firstAid.warnings.map((warning, idx) => (
              <li key={`${idx}-${warning.slice(0, 20)}`}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {firstAid.sources && firstAid.sources.length > 0 && (
        <div className="mt-4 border-t border-slate-100 pt-3">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Retrieved Knowledge Sources
          </p>
          <ul className="mt-2 space-y-1.5">
            {firstAid.sources.map((src, idx) => (
              <li
                key={`${src.document}-${idx}`}
                className="text-xs text-slate-600"
              >
                <span className="font-semibold text-slate-800">{src.title}</span>{" "}
                — <code className="rounded bg-slate-100 px-1 py-0.5">{src.document}</code>
                {src.section ? ` (${src.section})` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
