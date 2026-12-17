"use client";

import dynamic from "next/dynamic";
import { Map } from "lucide-react";
import type { HospitalItem } from "@/lib/assess";

const HospitalMapClient = dynamic(() => import("./HospitalMapClient"), {
  ssr: false,
  loading: () => (
    <div className="flex h-80 w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-500">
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
  if (!visible) return null;
  if (hospitals.length === 0 && (userLat === null || userLng === null)) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <Map className="h-5 w-5 text-blue-700" aria-hidden="true" />
        <h2 className="text-lg font-bold text-slate-900">
          Interactive Hospital Map
        </h2>
      </div>
      <HospitalMapClient
        hospitals={hospitals}
        userLat={userLat}
        userLng={userLng}
      />
    </section>
  );
}
