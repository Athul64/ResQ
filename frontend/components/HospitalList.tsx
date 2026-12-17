"use client";

import { useState } from "react";
import { Building2, Loader2, MapPin, Navigation, Phone, Search } from "lucide-react";
import type { HospitalItem } from "@/lib/assess";

interface HospitalListProps {
  hospitals: HospitalItem[];
  loading: boolean;
  hasLocation: boolean;
  hasSearched: boolean;
  locationLabel?: string;
  searchError?: string | null;
  onSearchArea?: (query: string) => void;
}

export function HospitalList({
  hospitals,
  loading,
  hasLocation,
  hasSearched,
  locationLabel,
  searchError,
  onSearchArea,
}: HospitalListProps) {
  const [areaQuery, setAreaQuery] = useState("");
  const [emergencyOnly, setEmergencyOnly] = useState(false);

  const handleAreaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!areaQuery.trim() || !onSearchArea) return;
    onSearchArea(areaQuery.trim());
  };

  const hasMockOnly =
    hospitals.length > 0 &&
    hospitals.every((h) => h.source === "mock" || !h.verified);
  const hasAnyEmergencyTag = hospitals.some((h) => h.emergency_dept);
  const visibleHospitals = emergencyOnly
    ? hospitals.filter((h) => h.emergency_dept)
    : hospitals;

  return (
    <section className="animate-fade-up rounded-[2rem] border border-[#2D3B42]/10 bg-white p-6 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2D3B42]/10 pb-4">
        <div className="flex items-center gap-2.5">
          <Building2 className="h-5 w-5 text-[#EF4623]" aria-hidden="true" />
          <h2 className="font-serif text-3xl tracking-tight text-[#2D3B42]">
            Nearby <span className="italic text-[#EF4623]">Hospitals</span>
          </h2>
        </div>
        {hasMockOnly && (
          <span className="rounded-[30px] bg-[#FDF1EE] px-3.5 py-1 text-xs font-semibold text-[#2D3B42]">
            Mock Fallback Data (Unverified)
          </span>
        )}
      </div>

      {onSearchArea && (
        <form onSubmit={handleAreaSubmit} className="mt-4 flex flex-wrap gap-2">
          <input
            type="text"
            value={areaQuery}
            onChange={(e) => setAreaQuery(e.target.value)}
            placeholder="Search OpenStreetMap by city or area (e.g. Kochi)..."
            aria-label="Search city or area for nearest hospital"
            className="min-w-[200px] flex-1 rounded-[30px] border border-[#2D3B42]/15 bg-[#FDF1EE]/50 px-4 py-2 text-sm text-[#2D3B42] placeholder:text-[#2D3B42]/45 focus:border-[#EF4623] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={!areaQuery.trim() || loading}
            className="inline-flex items-center gap-1.5 rounded-[30px] bg-[#2D3B42] px-4 py-2 text-xs font-bold text-white shadow-lg shadow-[#EF4623]/20 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:bg-[#1f292e] disabled:opacity-40"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-3.5 w-3.5 text-[#EF4623]" aria-hidden="true" />
            )}
            <span>Find Nearest</span>
          </button>
        </form>
      )}

      {hasAnyEmergencyTag && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setEmergencyOnly(false)}
            className={`rounded-[30px] px-3 py-1 text-xs font-semibold ${
              !emergencyOnly
                ? "bg-[#2D3B42] text-white"
                : "border border-[#2D3B42]/15 bg-white text-[#2D3B42]"
            }`}
          >
            All Hospitals ({hospitals.length})
          </button>
          <button
            type="button"
            onClick={() => setEmergencyOnly(true)}
            className={`rounded-[30px] px-3 py-1 text-xs font-semibold ${
              emergencyOnly
                ? "bg-[#EF4623] text-white"
                : "border border-[#2D3B42]/15 bg-white text-[#2D3B42]"
            }`}
          >
            Emergency-Tagged
          </button>
        </div>
      )}

      {locationLabel && (
        <p className="mt-2.5 text-xs text-[#2D3B42]/70">
          Showing OpenStreetMap results near:{" "}
          <span className="font-semibold text-[#2D3B42]">{locationLabel}</span>
        </p>
      )}

      {searchError && (
        <p className="mt-3 rounded-2xl bg-[#FDF1EE] px-4 py-2.5 text-xs font-medium text-[#2D3B42]">
          {searchError}
        </p>
      )}

      {loading && hospitals.length === 0 ? (
        <p className="mt-4 text-base text-[#2D3B42]/70">
          Searching OpenStreetMap for nearby hospitals within 10 km...
        </p>
      ) : !hasLocation && hospitals.length === 0 ? (
        <p className="mt-4 rounded-3xl bg-[#FDF1EE] p-4 text-sm text-[#2D3B42] sm:text-base">
          Location permission was not granted. Share location above or enter a
          city/area name to find the nearest hospital on OpenStreetMap, or call{" "}
          <a href="tel:112" className="font-bold text-[#EF4623] underline">
            112
          </a>{" "}
          for emergency dispatch.
        </p>
      ) : hasSearched && visibleHospitals.length === 0 ? (
        <p className="mt-4 rounded-3xl bg-[#FDF1EE] p-4 text-sm text-[#2D3B42] sm:text-base">
          No matching hospitals were returned for your filter/coordinates. Call{" "}
          <a href="tel:112" className="font-bold text-[#EF4623] underline">
            112
          </a>{" "}
          for immediate assistance.
        </p>
      ) : (
        <ul className="mt-4 space-y-3.5">
          {visibleHospitals.map((hospital, idx) => {
            const directionsUrl = `https://www.openstreetmap.org/directions?to=${hospital.lat},${hospital.lng}`;
            const hasVerifiedPhone = Boolean(
              hospital.verified && hospital.phone && hospital.phone.trim()
            );

            return (
              <li
                key={`${hospital.name}-${idx}`}
                className={`rounded-3xl border p-4 transition-colors ${
                  idx === 0
                    ? "border-[#EF4623]/35 bg-[#FDF1EE]"
                    : "border-[#2D3B42]/10 bg-[#FDF1EE]/60 hover:bg-[#FDF1EE]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {idx === 0 && (
                        <span className="rounded-[30px] bg-[#EF4623] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                          Nearest Hospital
                        </span>
                      )}
                      {hospital.emergency_dept && (
                        <span className="rounded-[30px] bg-[#2D3B42] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                          Emergency Dept
                        </span>
                      )}
                      <h3 className="text-base font-bold text-[#2D3B42]">
                        {hospital.name}
                      </h3>
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-[#2D3B42]/75">
                      <MapPin
                        className="h-3.5 w-3.5 shrink-0 text-[#EF4623]"
                        aria-hidden="true"
                      />
                      <span>
                        {hospital.address || "Address not listed in OpenStreetMap"}
                      </span>
                    </p>
                  </div>
                  <span className="rounded-[30px] bg-white px-3 py-1 text-xs font-bold text-[#2D3B42] shadow-sm">
                    {hospital.distance_km.toFixed(2)} km
                  </span>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-[30px] bg-[#2D3B42] px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-[#EF4623]/20 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:bg-[#1f292e]"
                  >
                    <Navigation className="h-3.5 w-3.5 text-[#EF4623]" aria-hidden="true" />
                    <span>Directions</span>
                  </a>

                  {hasVerifiedPhone ? (
                    <a
                      href={`tel:${hospital.phone}`}
                      className="inline-flex items-center gap-1.5 rounded-[30px] border border-[#2D3B42]/15 bg-white px-4 py-2 text-xs font-semibold text-[#2D3B42] shadow-lg shadow-[#EF4623]/20 hover:bg-slate-50"
                    >
                      <Phone className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      <span>{hospital.phone}</span>
                    </a>
                  ) : (
                    <span className="text-xs text-[#2D3B42]/65">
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
