"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, HeartPulse, ShieldAlert } from "lucide-react";
import { EmergencyCallButton } from "@/components/EmergencyCallButton";
import { FirstAidSteps } from "@/components/FirstAidSteps";
import { HospitalList } from "@/components/HospitalList";
import { HospitalMap } from "@/components/HospitalMap";
import { SymptomInput } from "@/components/SymptomInput";
import { UrgencyBanner } from "@/components/UrgencyBanner";
import {
  fetchNearbyHospitals,
  streamAssessment,
  type FirstAidData,
  type HospitalItem,
  type UrgencyData,
} from "@/lib/assess";

type LocationStatus = "idle" | "locating" | "granted" | "denied" | "unsupported";

export default function HomePage() {
  const [text, setText] = useState("");
  const [isAssessing, setIsAssessing] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const [urgency, setUrgency] = useState<UrgencyData | null>(null);
  const [firstAid, setFirstAid] = useState<FirstAidData | null>(null);
  const [hospitals, setHospitals] = useState<HospitalItem[]>([]);
  const [hospitalsLoaded, setHospitalsLoaded] = useState(false);
  const [hospitalsLoading, setHospitalsLoading] = useState(false);
  const [locationLabel, setLocationLabel] = useState("");
  const [hospitalSearchError, setHospitalSearchError] = useState<string | null>(
    null
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [locationState, setLocationState] = useState<{
    lat: number | null;
    lng: number | null;
    status: LocationStatus;
  }>({
    lat: null,
    lng: null,
    status: "idle",
  });

  const abortRef = useRef<AbortController | null>(null);

  const loadHospitalsByCoords = useCallback(async (lat: number, lng: number) => {
    setHospitalsLoading(true);
    setHospitalSearchError(null);
    try {
      const res = await fetchNearbyHospitals({ lat, lng });
      setHospitals(res.hospitals);
      setHospitalsLoaded(true);
      if (res.message) setHospitalSearchError(res.message);
    } catch {
      setHospitalSearchError(
        "Unable to fetch nearby hospitals right now. Call 112 in an emergency."
      );
    } finally {
      setHospitalsLoading(false);
    }
  }, []);

  const handleAreaSearch = useCallback(async (query: string) => {
    setHospitalsLoading(true);
    setHospitalSearchError(null);
    try {
      const res = await fetchNearbyHospitals({ query });
      if (res.lat !== null && res.lng !== null) {
        setLocationState({
          lat: res.lat,
          lng: res.lng,
          status: "granted",
        });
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

  const requestLocation = useCallback(() => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setLocationState({ lat: null, lng: null, status: "unsupported" });
      return;
    }
    setLocationState((prev) => ({ ...prev, status: "locating" }));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLocationState({
          lat,
          lng,
          status: "granted",
        });
        setLocationLabel("");
        void loadHospitalsByCoords(lat, lng);
      },
      () => {
        setLocationState({ lat: null, lng: null, status: "denied" });
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
    );
  }, [loadHospitalsByCoords]);

  useEffect(() => {
    requestLocation();
    return () => {
      abortRef.current?.abort();
    };
  }, [requestLocation]);

  const handleAssess = async () => {
    const cleanText = text.trim();
    if (!cleanText) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setHasSubmitted(true);
    setIsAssessing(true);
    setErrorBanner(null);
    setUrgency(null);
    setFirstAid(null);
    setHospitalsLoaded(false);

    await streamAssessment(
      {
        text: cleanText,
        lat: locationState.lat,
        lng: locationState.lng,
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
        },
      },
      controller.signal
    );
  };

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

          <EmergencyCallButton compact />
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-[1400px] flex-1 flex-col justify-start gap-6 px-4 py-5 sm:px-6 sm:py-7 lg:px-10">
        {/* Responsive Hero + Symptom Intake grid */}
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
                Describe symptoms by text or voice. ResQ checks critical warning
                signs first, retrieves grounded first aid, and locates nearby
                hospitals.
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
              isAssessing={isAssessing}
              locationState={locationState}
              onRequestLocation={requestLocation}
            />
          </div>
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

        {hasSubmitted && !errorBanner && (
          <FirstAidSteps
            firstAid={firstAid}
            loading={isAssessing && !firstAid}
          />
        )}

        {/* OpenStreetMap Nearest Hospital Finder — always available via GPS or area search */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <HospitalList
              hospitals={hospitals}
              loading={(isAssessing && !hospitalsLoaded) || hospitalsLoading}
              hasLocation={
                locationState.lat !== null && locationState.lng !== null
              }
              hasSearched={hospitalsLoaded}
              locationLabel={locationLabel}
              searchError={hospitalSearchError}
              onSearchArea={handleAreaSearch}
            />
          </div>
          <div className="lg:col-span-7">
            <HospitalMap
              hospitals={hospitals}
              userLat={locationState.lat}
              userLng={locationState.lng}
              visible
            />
          </div>
        </div>

        {(urgency || firstAid || hospitalsLoaded) && (
          <aside className="rounded-3xl border border-[#2D3B42]/10 bg-[#FDF1EE]/75 p-5 text-sm leading-relaxed text-[#2D3B42]/85">
            <span className="font-bold text-[#2D3B42]">Medical Disclaimer:</span>{" "}
            {urgency?.disclaimer ||
              "ResQ provides preliminary informational support only. It does not diagnose medical conditions, prescribe treatments, or replace qualified healthcare professionals or emergency services."}
          </aside>
        )}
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
