"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HeartPulse, MapPin, ShieldAlert } from "lucide-react";
import { EmergencyCallButton } from "@/components/EmergencyCallButton";
import { SymptomInput } from "@/components/SymptomInput";
import type { PatientContext } from "@/lib/assess";

type LocationStatus =
  | "idle"
  | "locating"
  | "granted"
  | "denied"
  | "unsupported"
  | "demo";

export default function HomePage() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [isNavigating, setIsNavigating] = useState(false);
  const [context, setContext] = useState<PatientContext>({
    age_group: "adult",
    pregnant: false,
    conditions: [],
  });

  const [locationState, setLocationState] = useState<{
    lat: number | null;
    lng: number | null;
    status: LocationStatus;
  }>({
    lat: null,
    lng: null,
    status: "idle",
  });

  const requestLocation = useCallback(() => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setLocationState({ lat: null, lng: null, status: "unsupported" });
      return;
    }
    setLocationState((prev) => ({ ...prev, status: "locating" }));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationState({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          status: "granted",
        });
      },
      () => {
        setLocationState({ lat: null, lng: null, status: "denied" });
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
    );
  }, []);

  const handleUseDemoLocation = useCallback(() => {
    setLocationState({
      lat: 9.9679,
      lng: 76.2444,
      status: "demo",
    });
  }, []);

  useEffect(() => {
    requestLocation();
  }, [requestLocation]);

  const handleAssess = () => {
    const cleanText = text.trim();
    if (!cleanText) return;

    setIsNavigating(true);
    const params = new URLSearchParams();
    params.set("text", cleanText);
    if (locationState.lat !== null && locationState.lng !== null) {
      params.set("lat", String(locationState.lat));
      params.set("lng", String(locationState.lng));
    }
    params.set("age", context.age_group);
    if (context.pregnant) params.set("pregnant", "1");
    if (context.conditions.length > 0) {
      params.set("cond", context.conditions.join(","));
    }
    router.push(`/results?${params.toString()}`);
  };

  const hospitalFinderHref =
    locationState.lat !== null && locationState.lng !== null
      ? `/results?lat=${locationState.lat}&lng=${locationState.lng}`
      : "/results";

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-white text-[#2D3B42]">
      {/* Ambient Coral background blurs (#EF4623 at 10% opacity, 100-120px blur) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-28 -left-24 h-96 w-96 rounded-full bg-[#EF4623]/10 blur-[110px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-1/3 -right-28 h-[28rem] w-[28rem] rounded-full bg-[#EF4623]/10 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-24 left-1/3 h-80 w-80 rounded-full bg-[#EF4623]/10 blur-[100px]"
      />

      {/* Glassmorphism header */}
      <header className="sticky top-0 z-30 border-b border-[#2D3B42]/10 bg-white/80 backdrop-blur-[12px]">
        <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-10">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FDF1EE] text-[#EF4623] shadow-sm">
              <HeartPulse className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex items-baseline gap-2.5">
                <span className="font-serif text-2xl sm:text-3xl tracking-tight text-[#2D3B42]">
                  Res<span className="italic text-[#EF4623]">Q</span>
                </span>
                <span className="hidden text-xs font-medium tracking-wide text-[#2D3B42]/65 md:inline">
                  AI-Powered Medical Emergency Assistance System
                </span>
              </div>
              <p className="text-[11px] font-semibold tracking-wide text-[#EF4623] sm:text-xs">
                Intelligent Assistance When Every Second Matters.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={hospitalFinderHref}
              className="inline-flex items-center gap-1.5 rounded-[30px] border border-[#2D3B42]/15 bg-[#FDF1EE] px-4 py-2.5 text-sm font-semibold text-[#2D3B42] shadow-lg shadow-[#EF4623]/20 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:bg-[#fae2dc]"
            >
              <MapPin className="h-4 w-4 text-[#EF4623]" aria-hidden="true" />
              <span>Hospital Map</span>
            </Link>
            <EmergencyCallButton compact />
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-[1400px] flex-1 flex-col justify-center gap-6 px-4 py-5 sm:px-6 sm:py-7 lg:px-10">
        {/* Responsive above-the-fold Hero + Symptom Intake grid */}
        <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          <div className="animate-fade-up flex flex-col justify-between rounded-[2rem] bg-[#FDF1EE] p-6 sm:rounded-[2.5rem] sm:p-8 lg:col-span-5 xl:p-9">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#EF4623]">
                Preliminary Triage &amp; Rapid Guidance
              </p>
              <h1 className="mt-3 font-serif text-[52px] leading-[0.94] tracking-tight text-[#2D3B42] sm:text-[64px] lg:text-[72px] xl:text-[84px]">
                Care when <span className="italic text-[#EF4623]">every</span>{" "}
                second matters.
              </h1>
              <p className="mt-4 text-base leading-relaxed text-[#2D3B42]/85 sm:text-[18px]">
                Describe symptoms by text or voice, then click{" "}
                <strong className="text-[#2D3B42]">Analyse Symptoms</strong> to
                view urgency, first-aid remedies, and nearby hospitals on
                OpenStreetMap.
              </p>
            </div>

            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-[#EF4623]/20 bg-white/85 px-4 py-3.5 text-xs text-[#2D3B42] sm:text-sm">
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4623]"
                aria-hidden="true"
              />
              <p className="leading-snug">
                <span className="font-bold">Safety Notice:</span> Informational
                support only — not a medical diagnosis. In an emergency, call{" "}
                <a href="tel:112" className="font-bold text-[#EF4623] underline">
                  112
                </a>{" "}
                immediately.
              </p>
            </div>
          </div>

          <div className="flex lg:col-span-7">
            <SymptomInput
              text={text}
              onTextChange={setText}
              onSubmit={handleAssess}
              isAssessing={isNavigating}
              locationState={locationState}
              onRequestLocation={requestLocation}
              onUseDemoLocation={handleUseDemoLocation}
              context={context}
              onContextChange={setContext}
            />
          </div>
        </section>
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
