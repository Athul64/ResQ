"""Tests for /assess NDJSON streaming, LangGraph routing, CrewAI invocation, and fallbacks."""

import json
from typing import Any, Dict, List
from unittest.mock import patch

from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def _parse_ndjson(raw_text: str) -> List[Dict[str, Any]]:
    lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
    return [json.loads(line) for line in lines]


def test_assess_critical_red_flag_streams_urgency_first_and_bypasses_llm() -> None:
    with patch("agents.symptom_agent.run_symptom_analysis") as mock_symptom:
        response = client.post(
            "/assess",
            json={"text": "I have chest pain and sweating", "lat": 10.0, "lng": 76.0},
        )
        # Critical red flag must bypass LLM symptom analysis.
        mock_symptom.assert_not_called()

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/x-ndjson")

    events = _parse_ndjson(response.text)
    event_types = [e["type"] for e in events]
    assert event_types[0] == "urgency"
    assert event_types[-1] == "done"
    assert "first_aid" in event_types
    assert "hospitals" in event_types

    urgency = events[0]["data"]
    assert urgency["level"] == "critical"
    assert "Chest pain" in urgency["red_flags"]
    assert "112" in urgency["message"]
    assert urgency["bypassed_llm"] is True

    hospitals_event = next(e for e in events if e["type"] == "hospitals")
    assert len(hospitals_event["data"]) >= 1
    # Ensure mock fallback is explicitly labeled unverified.
    for h in hospitals_event["data"]:
        if h["source"] == "mock":
            assert h["verified"] is False


def test_assess_non_critical_invokes_crewai_and_grounds_first_aid() -> None:
    response = client.post(
        "/assess",
        json={"text": "I touched a hot pan and got a small burn on my finger", "lat": 10.0, "lng": 76.0},
    )
    assert response.status_code == 200
    events = _parse_ndjson(response.text)
    assert events[0]["type"] == "urgency"
    assert events[0]["data"]["level"] in {"moderate", "mild", "urgent"}
    assert events[0]["data"]["bypassed_llm"] is False

    first_aid = next(e for e in events if e["type"] == "first_aid")["data"]
    assert first_aid["grounded"] is True
    assert len(first_aid["steps"]) >= 1
    assert any(src["document"] == "burns.md" for src in first_aid["sources"])


def test_assess_without_location_still_succeeds() -> None:
    response = client.post(
        "/assess",
        json={"text": "Mild headache since this morning"},
    )
    assert response.status_code == 200
    events = _parse_ndjson(response.text)
    assert events[0]["type"] == "urgency"
    assert events[-1]["type"] == "done"
    hospitals = next(e for e in events if e["type"] == "hospitals")["data"]
    assert hospitals == []


def test_assess_missing_api_key_uses_safe_mock_fallback(monkeypatch) -> None:
    monkeypatch.setenv("MOCK_LLM", "false")
    monkeypatch.setenv("LLM_API_KEY", "")
    from config import get_settings

    get_settings.cache_clear()
    try:
        assert get_settings().use_mock_llm is True
        response = client.post("/assess", json={"text": "Twisted ankle with mild swelling"})
        assert response.status_code == 200
        events = _parse_ndjson(response.text)
        assert events[0]["type"] == "urgency"
        assert events[-1]["type"] == "done"
    finally:
        get_settings.cache_clear()


def test_assess_workflow_failure_emits_safe_fallback_event() -> None:
    async def broken_stream(*args, **kwargs):
        raise RuntimeError("Simulated workflow outage")
        yield  # pragma: no cover

    with patch("main.stream_assessment", side_effect=broken_stream):
        response = client.post("/assess", json={"text": "Dizziness and nausea"})
        assert response.status_code == 200
        events = _parse_ndjson(response.text)
        assert events[0]["type"] == "urgency"
        assert "112" in events[0]["data"]["message"]
        assert events[-1]["type"] == "done"


def test_crewai_is_actually_invoked_for_non_critical_flow() -> None:
    from crewai import Crew

    with patch.object(Crew, "kickoff", wraps=Crew.kickoff) as spy_kickoff:
        response = client.post(
            "/assess",
            json={"text": "I have a mild sprain in my ankle with slight swelling", "lat": 10.0, "lng": 76.0},
        )
        assert response.status_code == 200
        assert spy_kickoff.call_count >= 2


def test_hospitals_sorted_by_distance() -> None:
    from tools.maps_search import _build_mock_hospitals

    hospitals = _build_mock_hospitals(10.0, 76.0)
    distances = [h["distance_km"] for h in hospitals]
    assert distances == sorted(distances)
    assert all(h["source"] == "mock" and h["verified"] is False and h["phone"] == "" for h in hospitals)


def test_hospitals_endpoint_with_coords_and_area_geocode() -> None:
    resp_coords = client.get("/hospitals?lat=10.0&lng=76.0")
    assert resp_coords.status_code == 200
    data_coords = resp_coords.json()
    assert len(data_coords["hospitals"]) >= 1

    with patch("main.geocode_location_osm", return_value={"lat": 9.9312, "lng": 76.2673, "display_name": "Kochi, Kerala"}):
        resp_q = client.get("/hospitals?q=Kochi")
        assert resp_q.status_code == 200
        data_q = resp_q.json()
        assert data_q["location_label"] == "Kochi, Kerala"
        assert len(data_q["hospitals"]) >= 1
