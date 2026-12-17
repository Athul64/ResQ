"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { Map, Navigation } from "lucide-react";
import type { HospitalItem } from "@/lib/assess";

const HospitalMapClient = dynamic(() => import("./HospitalMapClient"), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 w-full items-center justify-center rounded-3xl border border-[#2D3B42]/10 bg-[#FDF1EE]/60 text-base text-[#2D3B42]/70 sm:h-72 lg:h-80">
      Loading interactive OpenStreetMap...
    </div>
  ),
});

interface HospitalMapProps {
  hospitals: HospitalItem[];
  userLat: number | null;
  userLng: number | null;
  visible: boolean;
}

export function HospitalMap({
  hospitals,
  userLat,
  userLng,
  visible,
}: HospitalMapProps) {
  const [etaMinutes, setEtaMinutes] = useState<number | null>(null);
  const [roadKm, setRoadKm] = useState<number | null>(null);

  const handleRouteComputed = useCallback(
    (eta: number | null, km: number | null) => {
      setEtaMinutes(eta);
      setRoadKm(km);
    },
    []
  );

  if (!visible) return null;

  const nearest = hospitals[0] ?? null;

  return (
    <section className="animate-fade-up rounded-[2rem] border border-[#2D3B42]/10 bg-white p-6 shadow-sm sm:rounded-[2.5rem] sm:p-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Map className="h-5 w-5 text-[#EF4623]" aria-hidden="true" />
          <h2 className="font-serif text-3xl tracking-tight text-[#2D3B42]">
            OpenStreetMap{" "}
            <span className="italic text-[#EF4623]">Nearest Hospital</span>
          </h2>
        </div>

        {nearest && (
          <div className="flex flex-wrap items-center gap-2.5 rounded-[30px] bg-[#FDF1EE] px-4 py-1.5 text-xs font-semibold text-[#2D3B42]">
            <span>
              Nearest: <strong className="text-[#EF4623]">{nearest.name}</strong> (
              {etaMinutes !== null && roadKm !== null
                ? `~${etaMinutes} min • ${roadKm} km road`
                : `${nearest.distance_km.toFixed(2)} km`}
              )
            </span>
            <a
              href={`https://www.openstreetmap.org/directions?to=${nearest.lat},${nearest.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-[30px] bg-[#EF4623] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#d83a19]"
            >
              <Navigation className="h-3 w-3" aria-hidden="true" />
              Route
            </a>
          </div>
        )}
      </div>

      {hospitals.length === 0 && (userLat === null || userLng === null) ? (
        <div className="flex h-56 w-full flex-col items-center justify-center rounded-3xl border border-dashed border-[#2D3B42]/20 bg-[#FDF1EE]/50 px-6 text-center text-sm text-[#2D3B42]/75">
          <p className="font-semibold text-[#2D3B42]">
            Share your browser location or search a city/area in Nearby
            Hospitals to display the nearest hospital on OpenStreetMap.
          </p>
        </div>
      ) : (
        <HospitalMapClient
          hospitals={hospitals}
          userLat={userLat}
          userLng={userLng}
          onRouteComputed={handleRouteComputed}
        />
      )}
    </section>
  );
}
