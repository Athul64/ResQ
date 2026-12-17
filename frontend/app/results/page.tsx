"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  HeartPulse,
  Loader2,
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
  type UrgencyData,
} from "@/lib/assess";

function ResultsContent() {
  const searchParams = useSearchParams();
  const symptomText = (searchParams.get("text") || "").trim();
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");

  const parsedLat =
    latParam !== null && latParam !== "" && !Number.isNaN(Number(latParam))
      ? Number(latParam)
      : null;
  const parsedLng =
    lngParam !== null && lngParam !== "" && !Number.isNaN(Number(lngParam))
      ? Number(lngParam)
      : null;

  const [isAssessing, setIsAssessing] = useState(Boolean(symptomText));
  const [urgency, setUrgency] = useState<UrgencyData | null>(null);
  const [firstAid, setFirstAid] = useState<FirstAidData | null>(null);
  const [hospitals, setHospitals] = useState<HospitalItem[]>([]);
  const [hospitalsLoaded, setHospitalsLoaded] = useState(false);
  const [hospitalsLoading, setHospitalsLoading] = useState(false);
  const [userLat, setUserLat] = useState<number | null>(parsedLat);
  const [userLng, setUserLng] = useState<number | null>(parsedLng);
  const [locationLabel, setLocationLabel] = useState("");
  const [hospitalSearchError, setHospitalSearchError] = useState<string | null>(
    null
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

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
    setHospitalsLoaded(false);

    void streamAssessment(
      {
        text: symptomText,
        lat: parsedLat,
        lng: parsedLng,
      },
      {
        onUrgency: (data) => {
          setUrgency(data);
        },
        onFirstAid: (data) => {
          setFirstAid(data);
        },
        onHospitals: (data) => {
          setHospitals(data);
          setHospitalsLoaded(true);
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
  }, [symptomText, parsedLat, parsedLng]);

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

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-white text-[#2D3B42]">
      {/* Ambient Coral background blurs */}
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
              <span>Analysing &amp; streaming guidance...</span>
            </div>
          )}
        </section>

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

        {/* First-Aid Remedies + Safety Notice */}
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
