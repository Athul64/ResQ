"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import type { HospitalItem } from "@/lib/assess";

interface HospitalMapClientProps {
  hospitals: HospitalItem[];
  userLat: number | null;
  userLng: number | null;
}

const userIcon = L.divIcon({
  className: "resq-user-marker",
  html: `<div style="width:16px;height:16px;border-radius:9999px;background:#0b5ed7;border:3px solid #ffffff;box-shadow:0 0 0 3px rgba(11,94,215,0.35);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

const hospitalIcon = L.divIcon({
  className: "resq-hospital-marker",
  html: `<div style="width:26px;height:26px;border-radius:9999px;background:#dc2626;color:#ffffff;font-weight:800;font-size:14px;display:flex;align-items:center;justify-content:center;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);">+</div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

export default function HospitalMapClient({
  hospitals,
  userLat,
  userLng,
}: HospitalMapClientProps) {
  const centerLat = userLat ?? hospitals[0]?.lat ?? 10.0;
  const centerLng = userLng ?? hospitals[0]?.lng ?? 76.0;

  return (
    <div className="h-80 w-full overflow-hidden rounded-xl border border-slate-200">
      <MapContainer
        center={[centerLat, centerLng]}
        zoom={13}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {userLat !== null && userLng !== null && (
          <Marker position={[userLat, userLng]} icon={userIcon}>
            <Popup>Your approximate location</Popup>
          </Marker>
        )}

        {hospitals.map((h, idx) => (
          <Marker
            key={`${h.name}-${idx}`}
            position={[h.lat, h.lng]}
            icon={hospitalIcon}
          >
            <Popup>
              <div className="space-y-1 text-xs">
                <p className="font-bold text-slate-900">{h.name}</p>
                <p className="text-slate-600">{h.distance_km.toFixed(2)} km away</p>
                {h.address && <p className="text-slate-600">{h.address}</p>}
                <a
                  href={`https://www.openstreetmap.org/directions?to=${h.lat},${h.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block font-semibold text-blue-700 underline"
                >
                  Open Directions
                </a>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
