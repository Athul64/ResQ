"use client";

import { Building2, MapPin, Navigation, Phone } from "lucide-react";
import type { HospitalItem } from "@/lib/assess";

interface HospitalListProps {
  hospitals: HospitalItem[];
  loading: boolean;
  hasLocation: boolean;
  hasSearched: boolean;
}

export function HospitalList({
  hospitals,
  loading,
  hasLocation,
  hasSearched,
}: HospitalListProps) {
  if (loading && hospitals.length === 0) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 text-blue-700">
          <Building2 className="h-5 w-5 animate-pulse" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900">Nearby Hospitals</h2>
        </div>
        <p className="mt-3 text-sm text-slate-500">
          Searching for hospitals within 10 km...
        </p>
      </section>
    );
  }

  if (!hasSearched) return null;

  const hasMockOnly =
    hospitals.length > 0 && hospitals.every((h) => h.source === "mock" || !h.verified);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-blue-700" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900">Nearby Hospitals</h2>
        </div>
        {hasMockOnly && (
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
            Mock Fallback Data (Unverified)
          </span>
        )}
      </div>

      {!hasLocation ? (
        <p className="mt-4 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-600">
          Location permission was not granted. Enable location sharing above to
          discover nearby hospitals on the map, or call{" "}
          <a href="tel:112" className="font-bold text-red-700 underline">
            112
          </a>{" "}
          for emergency dispatch.
        </p>
      ) : hospitals.length === 0 ? (
        <p className="mt-4 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-600">
          No nearby hospitals were returned for your current coordinates. Call{" "}
          <a href="tel:112" className="font-bold text-red-700 underline">
            112
          </a>{" "}
          for immediate assistance.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {hospitals.map((hospital, idx) => {
            const directionsUrl = `https://www.openstreetmap.org/directions?to=${hospital.lat},${hospital.lng}`;
            const hasVerifiedPhone = Boolean(
              hospital.verified && hospital.phone && hospital.phone.trim()
            );

            return (
              <li
                key={`${hospital.name}-${idx}`}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {hospital.name}
                    </h3>
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-600">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <span>
                        {hospital.address || "Address not listed in OpenStreetMap"}
                      </span>
                    </p>
                  </div>
                  <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-900">
                    {hospital.distance_km.toFixed(2)} km
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Directions</span>
                  </a>

                  {hasVerifiedPhone ? (
                    <a
                      href={`tel:${hospital.phone}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      <Phone className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      <span>{hospital.phone}</span>
                    </a>
                  ) : (
                    <span className="text-xs text-slate-500">
                      {hospital.verified
                        ? "Phone not listed — verify locally"
                        : "Unverified fallback entry — do not rely on hours/contact"}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
