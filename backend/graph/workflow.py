"""LangGraph orchestration workflow for ResQ emergency assessment."""

from __future__ import annotations

import asyncio
import time
from typing import Any, AsyncIterator, Dict, List, Optional

from langgraph.graph import END, START, StateGraph

from agents.first_aid_agent import run_first_aid_guidance
from agents.hospital_agent import run_hospital_search
from agents.symptom_agent import run_symptom_analysis
from agents.urgency_agent import run_emergency_assessment
from graph.redflags import detect_red_flags
from graph.state import ResQState, SymptomAnalysisResult
from tools.kb_retriever import retrieve_first_aid_docs

MEDICAL_DISCLAIMER = (
    "ResQ is an informational emergency-support prototype, not a medical diagnostic "
    "system or a replacement for professional medical care. If this may be an "
    "emergency, call 112 (or your local emergency number) immediately."
)


async def red_flag_detection_node(state: ResQState) -> Dict[str, Any]:
    """Deterministically detect life-threatening red flags before any LLM call."""
    t0 = time.perf_counter()
    raw_text = state.get("raw_text", "")
    flags = detect_red_flags(raw_text)
    is_critical = len(flags) > 0
    elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)

    trace_entry = {
        "step": "red_flag_detection",
        "label": "Deterministic Red-Flag Rules",
        "detail": (
            f"Detected critical signs: {', '.join(flags)} (bypassing LLM intake)"
            if is_critical
            else "No critical red flags matched; routing to CrewAI agents"
        ),
        "elapsed_ms": elapsed_ms,
        "status": "critical" if is_critical else "ok",
    }

    update: Dict[str, Any] = {
        "deterministic_red_flags": flags,
        "is_critical_red_flag": is_critical,
        "agents_trace": ["red_flag_detection"],
        "pipeline_trace": [trace_entry],
    }
    if is_critical:
        update["symptom_analysis"] = SymptomAnalysisResult(
            summary=f"Critical warning signs detected: {', '.join(flags)}.",
            symptoms=flags,
            severity_stated="critical",
            uncertainty_notes=[
                "Bypassed LLM symptom parsing so critical warning is shown immediately."
            ],
        ).model_dump()
    return update


def route_after_red_flags(state: ResQState) -> str:
    """Route critical red flags directly to emergency assessment, bypassing LLM intake."""
    if state.get("is_critical_red_flag"):
        return "emergency_assessment"
    return "symptom_analysis"


async def symptom_analysis_node(state: ResQState) -> Dict[str, Any]:
    """Run Symptom Analysis Agent (CrewAI + LangChain) for non-critical inputs."""
    t0 = time.perf_counter()
    raw_text = state.get("raw_text", "")
    try:
        analysis = await asyncio.to_thread(run_symptom_analysis, raw_text)
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "symptom_analysis": analysis,
            "crew_invoked": True,
            "agents_trace": ["symptom_analysis"],
            "pipeline_trace": [
                {
                    "step": "symptom_analysis",
                    "label": "CrewAI Symptom Analysis Agent",
                    "detail": f"Extracted {len(analysis.get('symptoms', []))} symptom indicator(s)",
                    "elapsed_ms": elapsed_ms,
                    "status": "ok",
                }
            ],
        }
    except Exception as exc:
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "symptom_analysis": SymptomAnalysisResult(
                summary=f"User reported: {raw_text[:200]}",
                symptoms=[],
                uncertainty_notes=["Symptom analysis fell back due to internal error."],
            ).model_dump(),
            "errors": [f"symptom_analysis: {exc}"],
            "agents_trace": ["symptom_analysis_fallback"],
            "pipeline_trace": [
                {
                    "step": "symptom_analysis",
                    "label": "Symptom Analysis Fallback",
                    "detail": "Used safe raw-text fallback",
                    "elapsed_ms": elapsed_ms,
                    "status": "fallback",
                }
            ],
        }


async def emergency_assessment_node(state: ResQState) -> Dict[str, Any]:
    """Classify urgency; deterministic critical red flags cannot be overridden."""
    t0 = time.perf_counter()
    raw_text = state.get("raw_text", "")
    red_flags = list(state.get("deterministic_red_flags") or [])
    symptom_analysis = dict(state.get("symptom_analysis") or {})
    patient_context = dict(state.get("patient_context") or {})

    try:
        urgency = await asyncio.to_thread(
            run_emergency_assessment,
            raw_text,
            symptom_analysis,
            red_flags,
            patient_context,
        )
        # Hard safety guard: never allow any LLM output to downgrade a critical red flag.
        if red_flags:
            urgency["level"] = "critical"
            urgency["red_flags"] = red_flags
            urgency["emergency_number"] = "112"
            urgency["bypassed_llm"] = True

        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        trace_entry = {
            "step": "emergency_assessment",
            "label": (
                "Critical Red-Flag Fast Path"
                if red_flags
                else "CrewAI Emergency Assessment Agent"
            ),
            "detail": f"Classified urgency as {str(urgency.get('level', '')).upper()}",
            "elapsed_ms": elapsed_ms,
            "status": "critical" if red_flags else "ok",
        }
        prior_trace = list(state.get("pipeline_trace") or [])
        urgency["trace"] = prior_trace + [trace_entry]

        return {
            "urgency": urgency,
            "crew_invoked": bool(state.get("crew_invoked", False) or not red_flags),
            "agents_trace": ["emergency_assessment"],
            "pipeline_trace": [trace_entry],
        }
    except Exception as exc:
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        level = "critical" if red_flags else "urgent"
        trace_entry = {
            "step": "emergency_assessment",
            "label": "Emergency Assessment Fallback",
            "detail": f"Conservative {level.upper()} fallback",
            "elapsed_ms": elapsed_ms,
            "status": "fallback",
        }
        prior_trace = list(state.get("pipeline_trace") or [])
        return {
            "urgency": {
                "level": level,
                "message": (
                    "Call emergency services (112) immediately."
                    if red_flags
                    else "Unable to complete full urgency scoring; seek prompt medical care if concerned."
                ),
                "red_flags": red_flags,
                "uncertainty": "Fallback urgency emitted due to assessment error.",
                "emergency_number": "112",
                "bypassed_llm": bool(red_flags),
                "follow_up_questions": [],
                "context_escalated": False,
                "trace": prior_trace + [trace_entry],
            },
            "errors": [f"emergency_assessment: {exc}"],
            "agents_trace": ["emergency_assessment_fallback"],
            "pipeline_trace": [trace_entry],
        }


async def first_aid_retrieval_node(state: ResQState) -> Dict[str, Any]:
    """Retrieve ChromaDB medical guidance and run First-Aid Agent."""
    t0 = time.perf_counter()
    raw_text = state.get("raw_text", "")
    is_critical = bool(state.get("is_critical_red_flag", False))

    try:
        retrieved = await asyncio.to_thread(retrieve_first_aid_docs, raw_text, 4)
        first_aid = await asyncio.to_thread(
            run_first_aid_guidance,
            raw_text,
            retrieved,
            is_critical,
        )
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "retrieved_docs": retrieved,
            "first_aid": first_aid,
            "crew_invoked": bool(
                state.get("crew_invoked", False) or (bool(retrieved) and not is_critical)
            ),
            "agents_trace": ["first_aid_retrieval"],
            "pipeline_trace": [
                {
                    "step": "first_aid_retrieval",
                    "label": "ChromaDB + First-Aid Agent",
                    "detail": (
                        f"Grounded {len(first_aid.get('steps', []))} step(s) from {len(retrieved)} chunk(s)"
                        if retrieved
                        else "No relevant local doc matched; safe refusal issued"
                    ),
                    "elapsed_ms": elapsed_ms,
                    "status": "ok" if retrieved else "fallback",
                }
            ],
        }
    except Exception as exc:
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "retrieved_docs": [],
            "first_aid": {
                "steps": [],
                "warnings": [],
                "sources": [],
                "grounded": False,
                "unavailable_reason": (
                    "Unable to retrieve first-aid instructions right now. "
                    "Contact a healthcare professional or call 112 if this may be an emergency."
                ),
            },
            "errors": [f"first_aid_retrieval: {exc}"],
            "agents_trace": ["first_aid_retrieval_fallback"],
            "pipeline_trace": [
                {
                    "step": "first_aid_retrieval",
                    "label": "First-Aid Retrieval Fallback",
                    "detail": "Unavailable right now",
                    "elapsed_ms": elapsed_ms,
                    "status": "fallback",
                }
            ],
        }


async def hospital_search_node(state: ResQState) -> Dict[str, Any]:
    """Find nearby hospitals via Hospital Finder Agent (OpenStreetMap + fallback)."""
    t0 = time.perf_counter()
    lat = state.get("lat")
    lng = state.get("lng")

    try:
        hospitals = await run_hospital_search(lat=lat, lng=lng, run_crew_summary=False)
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "hospitals": hospitals,
            "agents_trace": ["hospital_search"],
            "pipeline_trace": [
                {
                    "step": "hospital_search",
                    "label": "OpenStreetMap Hospital Finder",
                    "detail": (
                        f"Located {len(hospitals)} nearby hospital(s)"
                        if hospitals
                        else "Awaiting location / area search"
                    ),
                    "elapsed_ms": elapsed_ms,
                    "status": "ok",
                }
            ],
        }
    except Exception as exc:
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "hospitals": [],
            "errors": [f"hospital_search: {exc}"],
            "agents_trace": ["hospital_search_fallback"],
            "pipeline_trace": [
                {
                    "step": "hospital_search",
                    "label": "Hospital Search Fallback",
                    "detail": "Search skipped",
                    "elapsed_ms": elapsed_ms,
                    "status": "fallback",
                }
            ],
        }


async def final_response_node(state: ResQState) -> Dict[str, Any]:
    """Finalize workflow state with mandatory clinical disclaimer."""
    return {
        "disclaimer": MEDICAL_DISCLAIMER,
        "agents_trace": ["final_response"],
    }


def build_resq_graph():
    """Compile the ResQ LangGraph StateGraph."""
    builder = StateGraph(ResQState)

    builder.add_node("red_flag_detection", red_flag_detection_node)
    builder.add_node("symptom_analysis", symptom_analysis_node)
    builder.add_node("emergency_assessment", emergency_assessment_node)
    builder.add_node("first_aid_retrieval", first_aid_retrieval_node)
    builder.add_node("hospital_search", hospital_search_node)
    builder.add_node("final_response", final_response_node)

    builder.add_edge(START, "red_flag_detection")
    builder.add_conditional_edges(
        "red_flag_detection",
        route_after_red_flags,
        {
            "emergency_assessment": "emergency_assessment",
            "symptom_analysis": "symptom_analysis",
        },
    )
    builder.add_edge("symptom_analysis", "emergency_assessment")

    # Emit urgency before parallel first-aid retrieval and hospital discovery.
    builder.add_edge("emergency_assessment", "first_aid_retrieval")
    builder.add_edge("emergency_assessment", "hospital_search")

    builder.add_edge("first_aid_retrieval", "final_response")
    builder.add_edge("hospital_search", "final_response")
    builder.add_edge("final_response", END)

    return builder.compile()


resq_graph = build_resq_graph()


async def stream_assessment(
    text: str,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    patient_context: Optional[Dict[str, Any]] = None,
) -> AsyncIterator[Dict[str, Any]]:
    """Execute the LangGraph workflow and yield streaming NDJSON event dicts."""
    initial_state: ResQState = {
        "raw_text": text,
        "lat": lat,
        "lng": lng,
        "patient_context": patient_context or {},
        "deterministic_red_flags": [],
        "is_critical_red_flag": False,
        "crew_invoked": False,
        "agents_trace": [],
        "pipeline_trace": [],
        "errors": [],
        "disclaimer": MEDICAL_DISCLAIMER,
    }

    urgency_sent = False
    first_aid_sent = False
    hospitals_sent = False

    async for update in resq_graph.astream(initial_state, stream_mode="updates"):
        if "emergency_assessment" in update and not urgency_sent:
            urgency_payload = dict(update["emergency_assessment"].get("urgency") or {})
            urgency_payload["disclaimer"] = MEDICAL_DISCLAIMER
            urgency_sent = True
            yield {"type": "urgency", "data": urgency_payload}

        if "first_aid_retrieval" in update and not first_aid_sent:
            first_aid_payload = dict(update["first_aid_retrieval"].get("first_aid") or {})
            first_aid_sent = True
            yield {"type": "first_aid", "data": first_aid_payload}
            for step in update["first_aid_retrieval"].get("pipeline_trace") or []:
                yield {"type": "trace", "data": step}

        if "hospital_search" in update and not hospitals_sent:
            hospitals_payload = list(update["hospital_search"].get("hospitals") or [])
            hospitals_sent = True
            yield {"type": "hospitals", "data": hospitals_payload}
            for step in update["hospital_search"].get("pipeline_trace") or []:
                yield {"type": "trace", "data": step}

    yield {"type": "done", "data": None}
