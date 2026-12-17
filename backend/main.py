from __future__ import annotations

import json
from typing import AsyncIterator, Optional

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from agents.crew import list_agent_profiles
from config import get_settings
from graph.state import PatientContext
from graph.workflow import MEDICAL_DISCLAIMER, stream_assessment
from tools.maps_search import geocode_location_osm, search_nearby_hospitals
from tools.speech import transcribe_audio_bytes

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Informational medical emergency-support API powered by LangGraph, "
        "CrewAI, LangChain, and ChromaDB. Not a medical diagnostic system."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class AssessRequest(BaseModel):
    """Input payload for POST /assess."""

    text: str = Field(..., min_length=1, max_length=4000, description="Symptom description.")
    lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    lng: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    context: Optional[PatientContext] = None


@app.get("/health")
async def health_check() -> dict:
    """Return backend health and active integration mode."""
    return {
        "status": "ok",
        "service": "resq-backend",
        "version": settings.app_version,
        "mock_llm": settings.use_mock_llm,
        "llm_provider": settings.llm_provider,
        "llm_model": settings.llm_model,
        "speech_to_text_provider": settings.speech_to_text_provider,
        "agents": list_agent_profiles(),
    }


@app.post("/assess")
async def assess_symptoms(payload: AssessRequest) -> StreamingResponse:
    """Stream emergency assessment events as newline-delimited JSON (NDJSON)."""
    clean_text = payload.text.strip()
    if not clean_text:
        raise HTTPException(status_code=422, detail="Symptom description cannot be empty.")

    async def event_generator() -> AsyncIterator[str]:
        try:
            async for event in stream_assessment(
                text=clean_text,
                lat=payload.lat,
                lng=payload.lng,
                patient_context=payload.context.model_dump() if payload.context else None,
            ):
                yield json.dumps(event) + "\n"
        except Exception:
            fallback_urgency = {
                "type": "urgency",
                "data": {
                    "level": "urgent",
                    "message": (
                        "Unable to complete the assessment. "
                        "If this may be an emergency, call 112 now."
                    ),
                    "red_flags": [],
                    "uncertainty": "System error occurred during assessment.",
                    "emergency_number": "112",
                    "disclaimer": MEDICAL_DISCLAIMER,
                },
            }
            yield json.dumps(fallback_urgency) + "\n"
            yield json.dumps({"type": "done", "data": None}) + "\n"

    return StreamingResponse(
        event_generator(),
        media_type="application/x-ndjson",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/hospitals")
async def nearby_hospitals(
    lat: Optional[float] = Query(default=None, ge=-90.0, le=90.0),
    lng: Optional[float] = Query(default=None, ge=-180.0, le=180.0),
    q: Optional[str] = Query(default=None, min_length=1, max_length=200),
) -> dict:
    """Look up nearby hospitals via OpenStreetMap Overpass (with optional Nominatim geocoding)."""
    resolved_lat = lat
    resolved_lng = lng
    location_label = ""

    if (resolved_lat is None or resolved_lng is None) and q:
        geo = await geocode_location_osm(q)
        if geo is not None:
            resolved_lat = geo["lat"]
            resolved_lng = geo["lng"]
            location_label = geo["display_name"]
        else:
            return {
                "lat": None,
                "lng": None,
                "location_label": "",
                "hospitals": [],
                "message": "Could not locate that area on OpenStreetMap. Try a nearby city name or enable browser location.",
            }

    if resolved_lat is None or resolved_lng is None:
        return {
            "lat": None,
            "lng": None,
            "location_label": "",
            "hospitals": [],
            "message": "Provide coordinates or an area name to search OpenStreetMap.",
        }

    hospitals = await search_nearby_hospitals(lat=resolved_lat, lng=resolved_lng)
    return {
        "lat": resolved_lat,
        "lng": resolved_lng,
        "location_label": location_label,
        "hospitals": hospitals,
        "message": "",
    }


@app.post("/transcribe")
async def transcribe_audio(file: UploadFile = File(...)) -> dict:
    """Transcribe uploaded voice audio into editable symptom text."""
    audio_bytes = await file.read()
    return await transcribe_audio_bytes(
        audio_bytes=audio_bytes,
        filename=file.filename or "recording.webm",
        content_type=file.content_type or "audio/webm",
    )
