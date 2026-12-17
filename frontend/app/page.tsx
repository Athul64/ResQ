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
    setHospitals([]);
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
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-white shadow-sm">
                <HeartPulse className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                  ResQ
                </h1>
                <p className="text-xs font-medium text-slate-500">
                  AI-Powered Medical Emergency Assistance System
                </p>
              </div>
            </div>
            <p className="mt-2 text-sm font-semibold text-blue-700">
              Intelligent Assistance When Every Second Matters.
            </p>
          </div>

          <EmergencyCallButton />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-950">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
          <p>
            <span className="font-bold">Safety Notice:</span> ResQ is an
            informational emergency-support prototype, not a medical diagnostic
            system. In any life-threatening situation, call{" "}
            <a href="tel:112" className="font-bold underline">
              112
            </a>{" "}
            immediately.
          </p>
        </div>

        <SymptomInput
          text={text}
          onTextChange={setText}
          onSubmit={handleAssess}
          isAssessing={isAssessing}
          locationState={locationState}
          onRequestLocation={requestLocation}
        />

        {errorBanner && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-2xl border-2 border-red-400 bg-red-50 p-5 text-red-950 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-600" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold">{errorBanner}</p>
                <p className="mt-1 text-xs text-red-800">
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
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <FirstAidSteps
              firstAid={firstAid}
              loading={isAssessing && !firstAid}
            />
            <HospitalList
              hospitals={hospitals}
              loading={isAssessing && !hospitalsLoaded}
              hasLocation={
                locationState.lat !== null && locationState.lng !== null
              }
              hasSearched={hospitalsLoaded || !isAssessing}
            />
          </div>
        )}

        {hasSubmitted && !errorBanner && (
          <HospitalMap
            hospitals={hospitals}
            userLat={locationState.lat}
            userLng={locationState.lng}
            visible={hospitalsLoaded}
          />
        )}

        {(urgency || firstAid || hospitalsLoaded) && (
          <aside className="rounded-xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600">
            <span className="font-bold text-slate-800">Medical Disclaimer:</span>{" "}
            {urgency?.disclaimer ||
              "ResQ provides preliminary informational support only. It does not diagnose medical conditions, prescribe treatments, or replace qualified healthcare professionals or emergency services."}
          </aside>
        )}
      </main>

      <footer className="mx-auto max-w-5xl border-t border-slate-200 px-4 py-6 text-xs text-slate-500">
        <p>
          ResQ – AI-Powered Medical Emergency Assistance System. Informational
          prototype only; not a substitute for professional medical care.
        </p>
      </footer>
    </div>
  );
}
