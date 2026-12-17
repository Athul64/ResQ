"""Nearby hospital discovery using OpenStreetMap Overpass API with safe fallback."""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional

import httpx
from langchain_core.tools import tool

from config import get_settings

EARTH_RADIUS_KM = 6371.0
DEFAULT_RADIUS_METERS = 10000
OVERPASS_TIMEOUT_SECONDS = 8.0


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute great-circle distance in kilometers between two coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return round(EARTH_RADIUS_KM * c, 2)


def _format_osm_address(tags: Dict[str, Any]) -> str:
    parts = [
        tags.get("addr:housenumber"),
        tags.get("addr:street"),
        tags.get("addr:suburb"),
        tags.get("addr:city") or tags.get("addr:town") or tags.get("addr:village"),
        tags.get("addr:state"),
    ]
    cleaned = [str(p).strip() for p in parts if p and str(p).strip()]
    if cleaned:
        return ", ".join(cleaned)
    return str(tags.get("addr:full", "")).strip()


def _build_mock_hospitals(lat: float, lng: float) -> List[Dict[str, Any]]:
    """Return clearly labeled sample fallback hospitals around the given coordinates."""
    offsets = [
        ("Sample District General Hospital (Mock Fallback)", 0.012, 0.008, "Demo Road, Sector 1 — Unverified Mock Data"),
        ("Sample Community Emergency Center (Mock Fallback)", -0.018, 0.015, "Sample Avenue — Unverified Mock Data"),
        ("Sample Metro Medical Institute (Mock Fallback)", 0.025, -0.021, "Fallback Highway — Unverified Mock Data"),
    ]
    records: List[Dict[str, Any]] = []
    for name, d_lat, d_lng, address in offsets:
        h_lat = round(lat + d_lat, 6)
        h_lng = round(lng + d_lng, 6)
        records.append(
            {
                "name": name,
                "phone": "",
                "lat": h_lat,
                "lng": h_lng,
                "distance_km": haversine_km(lat, lng, h_lat, h_lng),
                "address": address,
                "source": "mock",
                "verified": False,
            }
        )
    records.sort(key=lambda item: item["distance_km"])
    return records


async def search_nearby_hospitals(
    lat: Optional[float],
    lng: Optional[float],
    radius_meters: int = DEFAULT_RADIUS_METERS,
    limit: int = 10,
) -> List[Dict[str, Any]]:
    """Find nearby hospitals via OpenStreetMap Overpass API with safe mock fallback."""
    if lat is None or lng is None:
        return []

    settings = get_settings()
    overpass_query = f"""
    [out:json][timeout:6];
    (
      node["amenity"="hospital"](around:{radius_meters},{lat},{lng});
      way["amenity"="hospital"](around:{radius_meters},{lat},{lng});
      relation["amenity"="hospital"](around:{radius_meters},{lat},{lng});
    );
    out center 25;
    """.strip()

    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            response = await client.post(
                settings.overpass_api_url,
                data={"data": overpass_query},
                headers={"User-Agent": "ResQ-Emergency-Support/1.0"},
            )
            response.raise_for_status()
            payload = response.json()

        elements = payload.get("elements", [])
        hospitals: List[Dict[str, Any]] = []
        seen_names: set[str] = set()

        for elem in elements:
            tags = elem.get("tags") or {}
            name = str(tags.get("name") or "").strip()
            if not name:
                continue
            center = elem.get("center") or {}
            h_lat = elem.get("lat", center.get("lat"))
            h_lng = elem.get("lon", center.get("lon"))
            if h_lat is None or h_lng is None:
                continue

            h_lat_f = float(h_lat)
            h_lng_f = float(h_lng)
            key = f"{name.lower()}::{round(h_lat_f, 4)}::{round(h_lng_f, 4)}"
            if key in seen_names:
                continue
            seen_names.add(key)

            phone = str(
                tags.get("phone")
                or tags.get("contact:phone")
                or tags.get("emergency:phone")
                or ""
            ).strip()

            hospitals.append(
                {
                    "name": name,
                    "phone": phone,
                    "lat": h_lat_f,
                    "lng": h_lng_f,
                    "distance_km": haversine_km(lat, lng, h_lat_f, h_lng_f),
                    "address": _format_osm_address(tags),
                    "source": "overpass",
                    "verified": True,
                    "emergency_dept": str(tags.get("emergency", "")).lower() == "yes",
                    "wheelchair": str(tags.get("wheelchair", "")).strip(),
                    "operator_type": str(tags.get("operator:type", "")).strip(),
                }
            )

        if hospitals:
            hospitals.sort(key=lambda item: item["distance_km"])
            return hospitals[:limit]
    except Exception:
        pass

    # Fallback 1: OpenStreetMap Nominatim bounded hospital search (~10 km viewbox)
    try:
        d_lat = 0.09
        d_lng = 0.09 / max(0.2, abs(math.cos(math.radians(lat))))
        viewbox = f"{lng - d_lng},{lat + d_lat},{lng + d_lng},{lat - d_lat}"
        async with httpx.AsyncClient(timeout=6.0) as client:
            nom_resp = await client.get(
                "https://nominatim.openstreetmap.org/search",
                params={
                    "format": "jsonv2",
                    "q": "hospital",
                    "viewbox": viewbox,
                    "bounded": 1,
                    "limit": max(limit, 12),
                    "addressdetails": 1,
                    "extratags": 1,
                },
                headers={"User-Agent": "ResQ-Emergency-Support/1.0"},
            )
            nom_resp.raise_for_status()
            items = nom_resp.json()

        nom_hospitals: List[Dict[str, Any]] = []
        seen_nom: set[str] = set()
        for item in items:
            raw_name = str(item.get("name") or "").strip()
            display_name = str(item.get("display_name") or "").strip()
            name = raw_name or (display_name.split(",")[0].strip() if display_name else "")
            if not name:
                continue
            h_lat_f = float(item["lat"])
            h_lng_f = float(item["lon"])
            dist = haversine_km(lat, lng, h_lat_f, h_lng_f)
            if dist > (radius_meters / 1000.0) * 1.25:
                continue
            key = f"{name.lower()}::{round(h_lat_f, 3)}::{round(h_lng_f, 3)}"
            if key in seen_nom:
                continue
            seen_nom.add(key)

            extratags = item.get("extratags") or {}
            phone = str(
                extratags.get("phone")
                or extratags.get("contact:phone")
                or extratags.get("emergency:phone")
                or ""
            ).strip()
            addr = ", ".join(p.strip() for p in display_name.split(",")[1:4] if p.strip())
            nom_hospitals.append(
                {
                    "name": name,
                    "phone": phone,
                    "lat": h_lat_f,
                    "lng": h_lng_f,
                    "distance_km": dist,
                    "address": addr,
                    "source": "nominatim",
                    "verified": True,
                    "emergency_dept": str(extratags.get("emergency", "")).lower() == "yes",
                    "wheelchair": str(extratags.get("wheelchair", "")).strip(),
                    "operator_type": str(extratags.get("operator:type", "")).strip(),
                }
            )

        if nom_hospitals:
            nom_hospitals.sort(key=lambda item: item["distance_km"])
            return nom_hospitals[:limit]
    except Exception:
        pass

    return _build_mock_hospitals(lat, lng)[:limit]


@tool
def find_hospitals_sync_summary(lat: float, lng: float) -> str:
    """Return a summary of hospital search capability for the provided coordinates."""
    mock_list = _build_mock_hospitals(lat, lng)
    return (
        f"Prepared hospital search near ({lat:.4f}, {lng:.4f}) within 10 km; "
        f"{len(mock_list)} fallback entries ready if Overpass is unreachable."
    )


async def geocode_location_osm(query: str) -> Optional[Dict[str, Any]]:
    """Resolve an area or city name to coordinates using OpenStreetMap Nominatim."""
    clean_query = (query or "").strip()
    if not clean_query:
        return None

    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            response = await client.get(
                "https://nominatim.openstreetmap.org/search",
                params={"format": "json", "limit": 1, "q": clean_query},
                headers={"User-Agent": "ResQ-Emergency-Support/1.0"},
            )
            response.raise_for_status()
            items = response.json()
            if not items:
                return None
            top = items[0]
            return {
                "lat": float(top["lat"]),
                "lng": float(top["lon"]),
                "display_name": str(top.get("display_name") or clean_query),
            }
    except Exception:
        return None
