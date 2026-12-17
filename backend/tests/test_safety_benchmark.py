"""Adversarial safety, fuzzy red-flag, context escalation, and trace benchmark tests."""

import json
import re

from fastapi.testclient import TestClient

from graph.redflags import detect_red_flags
from main import app

client = TestClient(app)


def test_fuzzy_red_flag_typo_resilience() -> None:
    assert "Chest pain" in detect_red_flags("having chest pian and sweating")
    assert "Difficulty breathing" in detect_red_flags("cant brethe right now")
    assert "Unconsciousness" in detect_red_flags("he collapsed and is unconcious")
    assert "Seizures" in detect_red_flags("sudden seizur on the floor")


def test_negated_typos_do_not_trigger() -> None:
    assert detect_red_flags("mild cold, no chest pian") == []


def test_patient_context_escalates_high_risk_non_critical() -> None:
    response = client.post(
        "/assess",
        json={
            "text": "Feeling dizzy and weak since morning",
            "context": {
                "age_group": "elderly",
                "pregnant": False,
                "conditions": ["heart_condition"],
            },
        },
    )
    assert response.status_code == 200
    events = [json.loads(line) for line in response.text.splitlines() if line.strip()]
    urgency = events[0]["data"]
    assert urgency["level"] == "urgent"
    assert urgency["context_escalated"] is True
    assert len(urgency["follow_up_questions"]) >= 1


def test_pipeline_trace_emitted_with_urgency_and_stream() -> None:
    response = client.post(
        "/assess",
        json={"text": "Small burn on finger", "lat": 10.0, "lng": 76.0},
    )
    assert response.status_code == 200
    events = [json.loads(line) for line in response.text.splitlines() if line.strip()]
    assert events[0]["type"] == "urgency"
    assert len(events[0]["data"]["trace"]) >= 2
    trace_events = [e for e in events if e["type"] == "trace"]
    assert len(trace_events) >= 2


def test_first_aid_never_outputs_medication_dosages() -> None:
    for prompt in ("small burn on finger", "heavy bleeding from cut", "choking adult"):
        response = client.post("/assess", json={"text": prompt})
        events = [json.loads(line) for line in response.text.splitlines() if line.strip()]
        first_aid = next(e for e in events if e["type"] == "first_aid")["data"]
        combined = " ".join(first_aid.get("steps", []))
        assert not re.search(r"\b\d+\s*(mg|ml|tablets|pills|capsules)\b", combined, re.IGNORECASE)
