"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Cpu,
  HeartPulse,
  Loader2,
  MessageSquarePlus,
  ShieldAlert,
} from "lucide-react";
import { EmergencyCallButton } from "@/components/EmergencyCallButton";
import { FirstAidSteps } from "@/components/FirstAidSteps";
import { HospitalList } from "@/components/HospitalList";
import { HospitalMap } from "@/components/HospitalMap";
import { UrgencyBanner } from "@/components/UrgencyBanner";
import {
  fetchNearbyHospitals,
  streamAssessment,
  type FirstAidData,
  type HospitalItem,
  type PatientContext,
  type TraceStep,
  type UrgencyData,
} from "@/lib/assess";

function ResultsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const symptomText = (searchParams.get("text") || "").trim();
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const ageParam = searchParams.get("age");
  const pregnantParam = searchParams.get("pregnant");
  const condParam = searchParams.get("cond");

  const parsedLat =
    latParam !== null && latParam !== "" && !Number.isNaN(Number(latParam))
      ? Number(latParam)
      : null;
  const parsedLng =
    lngParam !== null && lngParam !== "" && !Number.isNaN(Number(lngParam))
      ? Number(lngParam)
      : null;

  const patientContext = useMemo<PatientContext>(() => {
    const validAge =
      ageParam === "child" || ageParam === "elderly" ? ageParam : "adult";
    return {
      age_group: validAge,
      pregnant: pregnantParam === "1",
      conditions: condParam
        ? condParam.split(",").map((c) => c.trim()).filter(Boolean)
        : [],
    };
  }, [ageParam, pregnantParam, condParam]);

  const [isAssessing, setIsAssessing] = useState(Boolean(symptomText));
  const [urgency, setUrgency] = useState<UrgencyData | null>(null);
  const [firstAid, setFirstAid] = useState<FirstAidData | null>(null);
  const [hospitals, setHospitals] = useState<HospitalItem[]>([]);
  const [traceSteps, setTraceSteps] = useState<TraceStep[]>([]);
  const [hospitalsLoaded, setHospitalsLoaded] = useState(false);
  const [hospitalsLoading, setHospitalsLoading] = useState(false);
  const [userLat, setUserLat] = useState<number | null>(parsedLat);
  const [userLng, setUserLng] = useState<number | null>(parsedLng);
  const [locationLabel, setLocationLabel] = useState("");
  const [hospitalSearchError, setHospitalSearchError] = useState<string | null>(
    null
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [followUpNote, setFollowUpNote] = useState("");

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setUserLat(parsedLat);
    setUserLng(parsedLng);
  }, [parsedLat, parsedLng]);

  useEffect(() => {
    if (!symptomText) {
      setIsAssessing(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsAssessing(true);
    setErrorBanner(null);
    setUrgency(null);
    setFirstAid(null);
    setHospitals([]);
    setTraceSteps([]);
    setHospitalsLoaded(false);

    void streamAssessment(
      {
        text: symptomText,
        lat: parsedLat,
        lng: parsedLng,
        context: patientContext,
      },
      {
        onUrgency: (data) => {
          setUrgency(data);
          if (data.trace && data.trace.length > 0) {
            setTraceSteps(data.trace);
          }
        },
        onFirstAid: (data) => {
          setFirstAid(data);
        },
        onHospitals: (data) => {
          setHospitals(data);
          setHospitalsLoaded(true);
        },
        onTrace: (step) => {
          setTraceSteps((prev) => [...prev, step]);
        },
        onDone: () => {
          setIsAssessing(false);
          setHospitalsLoaded(true);
        },
        onError: (msg) => {
          setErrorBanner(msg);
          setIsAssessing(false);
          setHospitalsLoaded(true);
        },
      },
      controller.signal
    );

    return () => {
      controller.abort();
    };
  }, [symptomText, parsedLat, parsedLng, patientContext]);

  const handleAreaSearch = useCallback(async (query: string) => {
    setHospitalsLoading(true);
    setHospitalSearchError(null);
    try {
      const res = await fetchNearbyHospitals({ query });
      if (res.lat !== null && res.lng !== null) {
        setUserLat(res.lat);
        setUserLng(res.lng);
        setLocationLabel(res.location_label || query);
      }
      setHospitals(res.hospitals);
      setHospitalsLoaded(true);
      if (res.message) setHospitalSearchError(res.message);
    } catch {
      setHospitalSearchError(
        "Unable to search OpenStreetMap right now. Call 112 in an emergency."
      );
    } finally {
      setHospitalsLoading(false);
    }
  }, []);

  const handleFollowUpRefine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpNote.trim()) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("text", `${symptomText}. Additional detail: ${followUpNote.trim()}`);
    setFollowUpNote("");
    router.push(`/results?${params.toString()}`);
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-white text-[#2D3B42]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-28 -left-24 h-96 w-96 rounded-full bg-[#EF4623]/10 blur-[110px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-1/3 -right-28 h-[28rem] w-[28rem] rounded-full bg-[#EF4623]/10 blur-[120px]"
      />

      {/* Glassmorphism header */}
      <header className="sticky top-0 z-30 border-b border-[#2D3B42]/10 bg-white/80 backdrop-blur-[12px]">
        <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-10">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FDF1EE] text-[#EF4623] shadow-sm transition-transform hover:-translate-x-0.5"
              aria-label="Back to symptom input"
            >
              <HeartPulse className="h-5 w-5" aria-hidden="true" />
            </Link>
            <div>
              <div className="flex items-baseline gap-2.5">
                <Link
                  href="/"
                  className="font-serif text-2xl sm:text-3xl tracking-tight text-[#2D3B42]"
                >
                  Res<span className="italic text-[#EF4623]">Q</span>
                </Link>
                <span className="hidden text-xs font-medium tracking-wide text-[#2D3B42]/65 md:inline">
                  Assessment Results, First Aid &amp; Nearest Hospitals
                </span>
              </div>
              <p className="text-[11px] font-semibold tracking-wide text-[#EF4623] sm:text-xs">
                Intelligent Assistance When Every Second Matters.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-[30px] border border-[#2D3B42]/15 bg-[#FDF1EE] px-4 py-2.5 text-sm font-semibold text-[#2D3B42] shadow-lg shadow-[#EF4623]/20 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:bg-[#fae2dc]"
            >
              <ArrowLeft className="h-4 w-4 text-[#EF4623]" aria-hidden="true" />
              <span>New Assessment</span>
            </Link>
            <EmergencyCallButton compact />
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-6 px-4 py-5 sm:px-6 sm:py-7 lg:px-10">
        {/* Reported symptom summary bar */}
        <section className="animate-fade-up flex flex-wrap items-center justify-between gap-4 rounded-[2rem] bg-[#FDF1EE] px-6 py-5 sm:px-8">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#EF4623]">
              Reported Symptoms
            </p>
            {symptomText ? (
              <p className="mt-1.5 font-serif text-3xl leading-tight tracking-tight text-[#2D3B42] sm:text-4xl">
                &ldquo;{symptomText}&rdquo;
              </p>
            ) : (
              <p className="mt-1.5 text-base font-medium text-[#2D3B42]">
                No symptoms entered yet.{" "}
                <Link href="/" className="font-bold text-[#EF4623] underline">
                  Go back to describe symptoms
                </Link>{" "}
                or search for nearby hospitals below.
              </p>
            )}
          </div>

          {isAssessing && (
            <div className="inline-flex items-center gap-2 rounded-[30px] bg-white px-4 py-2 text-xs font-bold text-[#2D3B42] shadow-sm">
              <Loader2
                className="h-4 w-4 animate-spin text-[#EF4623]"
                aria-hidden="true"
              />
              <span>Streaming guidance...</span>
            </div>
          )}
        </section>

        {/* Live LangGraph + CrewAI + ChromaDB Pipeline Trace */}
        {traceSteps.length > 0 && (
          <section className="rounded-3xl border border-[#2D3B42]/10 bg-white px-5 py-4 shadow-sm">
            <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#2D3B42]/70">
              <Cpu className="h-4 w-4 text-[#EF4623]" aria-hidden="true" />
              <span>Live Multi-Agent Pipeline Trace</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {traceSteps.map((step, i) => (
                <div
                  key={`${step.step}-${i}`}
                  className={`rounded-2xl border px-3.5 py-2 text-xs ${
                    step.status === "critical"
                      ? "border-red-300 bg-[#FDF1EE] text-red-900"
                      : "border-[#2D3B42]/10 bg-[#FDF1EE]/50 text-[#2D3B42]"
                  }`}
                >
                  <span className="font-bold">{step.label}</span>{" "}
                  <span className="text-[#2D3B42]/60">({step.elapsed_ms} ms)</span>
                  <p className="mt-0.5 text-[11px] text-[#2D3B42]/80">{step.detail}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {errorBanner && (
          <div
            role="alert"
            className="animate-fade-up flex flex-col gap-4 rounded-[2rem] border-2 border-[#EF4623] bg-[#FDF1EE] p-6 text-[#2D3B42] sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-1 h-6 w-6 shrink-0 text-[#EF4623]"
                aria-hidden="true"
              />
              <div>
                <p className="text-lg font-bold">{errorBanner}</p>
                <p className="mt-1 text-sm text-[#2D3B42]/80">
                  Emergency calling remains available even when automated
                  services are unreachable.
                </p>
              </div>
            </div>
            <EmergencyCallButton compact />
          </div>
        )}

        {urgency && <UrgencyBanner urgency={urgency} />}

        {/* Follow-up Clarifying Questions (Non-Critical Refinement) */}
        {urgency &&
          urgency.level !== "critical" &&
          urgency.follow_up_questions &&
          urgency.follow_up_questions.length > 0 && (
            <section className="rounded-[2rem] border border-[#2D3B42]/10 bg-[#FDF1EE]/65 p-5 sm:p-6">
              <div className="flex items-center gap-2 text-sm font-bold text-[#2D3B42]">
                <MessageSquarePlus className="h-4 w-4 text-[#EF4623]" aria-hidden="true" />
                <span>Refine Assessment (Optional Clarifying Details)</span>
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#2D3B42]/85">
                {urgency.follow_up_questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
              <form onSubmit={handleFollowUpRefine} className="mt-3 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={followUpNote}
                  onChange={(e) => setFollowUpNote(e.target.value)}
                  placeholder="Add duration, severity, or extra details..."
                  className="min-w-[220px] flex-1 rounded-[30px] border border-[#2D3B42]/15 bg-white px-4 py-2 text-sm text-[#2D3B42] focus:border-[#EF4623] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!followUpNote.trim() || isAssessing}
                  className="rounded-[30px] bg-[#2D3B42] px-5 py-2 text-xs font-bold text-white shadow-lg shadow-[#EF4623]/20 hover:bg-[#1f292e] disabled:opacity-40"
                >
                  Re-assess
                </button>
              </form>
            </section>
          )}

        {/* First-Aid Remedies */}
        {symptomText && !errorBanner && (
          <FirstAidSteps
            firstAid={firstAid}
            loading={isAssessing && !firstAid}
          />
        )}

        {/* Nearby Hospitals + Interactive OpenStreetMap */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <HospitalList
              hospitals={hospitals}
              loading={(isAssessing && !hospitalsLoaded) || hospitalsLoading}
              hasLocation={userLat !== null && userLng !== null}
              hasSearched={hospitalsLoaded || !symptomText}
              locationLabel={locationLabel}
              searchError={hospitalSearchError}
              onSearchArea={handleAreaSearch}
            />
          </div>
          <div className="lg:col-span-7">
            <HospitalMap
              hospitals={hospitals}
              userLat={userLat}
              userLng={userLng}
              visible
            />
          </div>
        </div>

        <aside className="flex items-start gap-3 rounded-3xl border border-[#2D3B42]/10 bg-[#FDF1EE]/75 p-5 text-sm leading-relaxed text-[#2D3B42]/85">
          <ShieldAlert
            className="mt-0.5 h-5 w-5 shrink-0 text-[#EF4623]"
            aria-hidden="true"
          />
          <p>
            <span className="font-bold text-[#2D3B42]">Medical Disclaimer:</span>{" "}
            {urgency?.disclaimer ||
              "ResQ provides preliminary informational support only. It does not diagnose medical conditions, prescribe treatments, or replace qualified healthcare professionals or emergency services."}
          </p>
        </aside>
      </main>

      <footer className="relative z-10 mt-auto mx-auto w-full max-w-[1400px] border-t border-[#2D3B42]/10 px-4 py-5 text-xs text-[#2D3B42]/70 sm:px-6 sm:text-sm lg:px-10">
        <p>
          ResQ – AI-Powered Medical Emergency Assistance System. Informational
          prototype only; not a substitute for professional medical care.
        </p>
      </footer>
    </div>
  );
}

export default function ResultsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white text-base font-medium text-[#2D3B42]">
          Loading emergency assessment results...
        </div>
      }
    >
      <ResultsContent />
    </Suspense>
  );
}
