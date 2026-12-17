"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useState } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import type { HospitalItem } from "@/lib/assess";

interface HospitalMapClientProps {
  hospitals: HospitalItem[];
  userLat: number | null;
  userLng: number | null;
  onRouteComputed?: (etaMinutes: number | null, roadKm: number | null) => void;
}

const userIcon = L.divIcon({
  className: "resq-user-marker",
  html: `<div style="width:16px;height:16px;border-radius:9999px;background:#2D3B42;border:3px solid #ffffff;box-shadow:0 0 0 4px rgba(45,59,66,0.28);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

const nearestHospitalIcon = L.divIcon({
  className: "resq-nearest-hospital-marker",
  html: `<div style="width:34px;height:34px;border-radius:9999px;background:#EF4623;color:#ffffff;font-weight:800;font-size:18px;display:flex;align-items:center;justify-content:center;border:3px solid #ffffff;box-shadow:0 0 0 5px rgba(239,70,35,0.28),0 4px 12px rgba(239,70,35,0.4);">+</div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 17],
});

const hospitalIcon = L.divIcon({
  className: "resq-hospital-marker",
  html: `<div style="width:26px;height:26px;border-radius:9999px;background:#2D3B42;color:#ffffff;font-weight:800;font-size:14px;display:flex;align-items:center;justify-content:center;border:2px solid #ffffff;box-shadow:0 2px 8px rgba(45,59,66,0.35);">+</div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

function MapViewportController({
  hospitals,
  userLat,
  userLng,
}: {
  hospitals: HospitalItem[];
  userLat: number | null;
  userLng: number | null;
}) {
  const map = useMap();

  useEffect(() => {
    const points: [number, number][] = [];
    if (userLat !== null && userLng !== null) {
      points.push([userLat, userLng]);
    }
    hospitals.slice(0, 5).forEach((h) => {
      points.push([h.lat, h.lng]);
    });

    if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 14 });
    } else if (points.length === 1) {
      map.setView(points[0], 13);
    }
  }, [map, hospitals, userLat, userLng]);

  return null;
}

export default function HospitalMapClient({
  hospitals,
  userLat,
  userLng,
  onRouteComputed,
}: HospitalMapClientProps) {
  const nearest = hospitals[0] ?? null;
  const centerLat = userLat ?? nearest?.lat ?? 10.0;
  const centerLng = userLng ?? nearest?.lng ?? 76.0;
  const [roadRoute, setRoadRoute] = useState<[number, number][] | null>(null);

  useEffect(() => {
    if (userLat === null || userLng === null || !nearest) {
      setRoadRoute(null);
      onRouteComputed?.(null, null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);

    const fetchOsrm = async () => {
      try {
        const url = `https://router.project-osrm.org/route/v1/driving/${userLng},${userLat};${nearest.lng},${nearest.lat}?overview=full&geometries=geojson`;
        const resp = await fetch(url, { signal: controller.signal });
        if (!resp.ok) throw new Error("OSRM failed");
        const data = (await resp.json()) as {
          routes?: Array<{
            duration: number;
            distance: number;
            geometry?: { coordinates?: [number, number][] };
          }>;
        };
        const route = data.routes?.[0];
        const coords = route?.geometry?.coordinates;
        if (route && coords && coords.length > 1) {
          setRoadRoute(coords.map(([lon, lat]) => [lat, lon]));
          onRouteComputed?.(
            Math.max(1, Math.round(route.duration / 60)),
            Math.round((route.distance / 1000) * 10) / 10
          );
          return;
        }
      } catch {
        // Fall back silently to straight dashed line
      }
      setRoadRoute(null);
      onRouteComputed?.(null, null);
    };

    void fetchOsrm();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [userLat, userLng, nearest, onRouteComputed]);

  return (
    <div className="h-64 w-full overflow-hidden rounded-3xl border border-[#2D3B42]/10 sm:h-72 lg:h-80">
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

        <MapViewportController
          hospitals={hospitals}
          userLat={userLat}
          userLng={userLng}
        />

        {userLat !== null && userLng !== null && nearest && (
          <Polyline
            positions={
              roadRoute ?? [
                [userLat, userLng],
                [nearest.lat, nearest.lng],
              ]
            }
            pathOptions={{
              color: "#EF4623",
              weight: roadRoute ? 4 : 3,
              dashArray: roadRoute ? undefined : "6 6",
              opacity: 0.9,
            }}
          />
        )}

        {userLat !== null && userLng !== null && (
          <Marker position={[userLat, userLng]} icon={userIcon}>
            <Popup>Your selected location</Popup>
          </Marker>
        )}

        {hospitals.map((h, idx) => (
          <Marker
            key={`${h.name}-${idx}`}
            position={[h.lat, h.lng]}
            icon={idx === 0 ? nearestHospitalIcon : hospitalIcon}
          >
            <Popup>
              <div className="space-y-1 text-xs text-[#2D3B42]">
                {idx === 0 && (
                  <p className="font-extrabold uppercase tracking-wider text-[#EF4623]">
                    Nearest Hospital
                  </p>
                )}
                <p className="font-bold">{h.name}</p>
                <p className="text-[#2D3B42]/75">{h.distance_km.toFixed(2)} km away</p>
                {h.address && <p className="text-[#2D3B42]/75">{h.address}</p>}
                <a
                  href={`https://www.openstreetmap.org/directions?to=${h.lat},${h.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block font-semibold text-[#EF4623] underline"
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
