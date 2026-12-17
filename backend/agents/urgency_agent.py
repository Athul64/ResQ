"""Specialist Emergency Assessment Agent backed by LangChain and CrewAI."""

from __future__ import annotations

import json
from typing import Any, Dict, List

from crewai import Agent, Crew, Process, Task
from langchain_core.prompts import ChatPromptTemplate

from graph.state import UrgencyLevel, UrgencyResult
from tools.llm_provider import ensure_writable_crewai_env, get_crewai_llm, get_langchain_llm

ensure_writable_crewai_env()

URGENCY_AGENT_ROLE = "Emergency Assessment Agent"
URGENCY_AGENT_GOAL = (
    "Evaluate symptom urgency accurately into critical, urgent, moderate, or mild, "
    "respecting all deterministic red flags and communicating uncertainty clearly."
)
URGENCY_AGENT_RESPONSIBILITIES = [
    "Evaluate emergency severity using structured symptoms and retrieved context.",
    "Never downgrade or override deterministic critical red-flag classifications.",
    "Clearly communicate uncertainty and advise contacting 112 when appropriate.",
    "Avoid false reassurance when symptoms are ambiguous or incomplete.",
]
URGENCY_SAFETY_INSTRUCTIONS = (
    "SAFETY RULES: Never diagnose a disease. Never minimize potentially serious "
    "symptoms. Return strictly valid JSON with keys: level (critical|urgent|moderate|mild), "
    "message (str), uncertainty (str)."
)

URGENCY_PROMPT = ChatPromptTemplate.from_messages(
    [
        (
            "system",
            "You are the {role}. Goal: {goal}\n{safety}\n"
            "Classify urgency conservatively. If uncertain between two levels, choose the higher urgency.\n"
            "Also return follow_up_questions (list of 2 concise clarifying questions to help refine non-critical triage).",
        ),
        (
            "human",
            "Classify urgency for the following input.\n"
            "User input: {raw_text}\n"
            "Patient context: {context_json}\n"
            "Structured symptoms: {symptom_json}\n"
            "Deterministic red flags: {red_flags}",
        ),
    ]
)

_ALLOWED_LEVELS = {"critical", "urgent", "moderate", "mild"}
_LEVEL_ORDER = {"mild": 0, "moderate": 1, "urgent": 2, "critical": 3}


def build_urgency_crew_agent() -> Agent:
    """Create the CrewAI Emergency Assessment specialist agent."""
    return Agent(
        role=URGENCY_AGENT_ROLE,
        goal=URGENCY_AGENT_GOAL,
        backstory=(
            "You are an emergency triage specialist focused on patient safety, "
            "red-flag awareness, and transparent communication of uncertainty."
        ),
        llm=get_crewai_llm(),
        allow_delegation=False,
        verbose=False,
    )


def _default_follow_up_questions(raw_text: str, symptom_analysis: Dict[str, Any]) -> List[str]:
    questions: List[str] = []
    if not symptom_analysis.get("duration"):
        questions.append("When did these symptoms first start, and are they getting worse?")
    if not symptom_analysis.get("severity_stated"):
        questions.append("How severe is the discomfort right now (mild, moderate, or hard to tolerate)?")
    if len(questions) < 2:
        questions.append("Are there any additional symptoms like fever, dizziness, or trouble breathing?")
    return questions[:3]


def _apply_context_escalation(
    level: UrgencyLevel,
    raw_text: str,
    patient_context: Optional[Dict[str, Any]],
) -> tuple[UrgencyLevel, bool]:
    """Escalate urgency conservatively for high-risk patient context."""
    if not patient_context:
        return level, False

    lowered = raw_text.lower()
    age_group = str(patient_context.get("age_group", "adult")).lower()
    pregnant = bool(patient_context.get("pregnant", False))
    conditions = {str(c).lower() for c in (patient_context.get("conditions") or [])}

    should_escalate = False
    if age_group == "elderly" and any(k in lowered for k in ("dizzy", "faint", "chest", "weak", "fall", "breath")):
        should_escalate = True
    if age_group == "child" and any(k in lowered for k in ("fever", "vomit", "dehydrat", "rash", "letharg", "burn")):
        should_escalate = True
    if pregnant and any(k in lowered for k in ("bleed", "dizzy", "faint", "headache", "swelling", "pain", "vomit")):
        should_escalate = True
    if ("heart_condition" in conditions or "heart" in conditions) and any(
        k in lowered for k in ("chest", "dizzy", "palpitation", "faint", "sweat")
    ):
        should_escalate = True
    if "asthma" in conditions and any(k in lowered for k in ("cough", "wheez", "breath", "tight")):
        should_escalate = True

    if should_escalate and _LEVEL_ORDER.get(level, 1) < _LEVEL_ORDER["urgent"]:
        return "urgent", True
    return level, False


def _parse_urgency_json(
    raw_output: str,
    red_flags: List[str],
    raw_text: str = "",
    symptom_analysis: Optional[Dict[str, Any]] = None,
    patient_context: Optional[Dict[str, Any]] = None,
) -> UrgencyResult:
    default_q = _default_follow_up_questions(raw_text, symptom_analysis or {})
    try:
        cleaned = raw_output.strip()
        if cleaned.startswith("```"):
            cleaned = cleaned.strip("`")
            if cleaned.lower().startswith("json"):
                cleaned = cleaned[4:].strip()
        data = json.loads(cleaned)
        level_raw = str(data.get("level", "moderate")).strip().lower()
        level: UrgencyLevel = (
            level_raw if level_raw in _ALLOWED_LEVELS else "moderate"  # type: ignore[assignment]
        )
        level, escalated = _apply_context_escalation(level, raw_text, patient_context)
        # Hard invariant: deterministic red flags can never be downgraded.
        if red_flags:
            level = "critical"
        message = str(data.get("message") or "").strip() or (
            "Please monitor symptoms closely and seek professional medical guidance."
        )
        if escalated:
            message = (
                f"{message} Urgency was elevated to Urgent due to the selected high-risk patient context."
            )
        uncertainty = str(data.get("uncertainty") or "").strip() or (
            "Preliminary automated guidance is not a clinical diagnosis."
        )
        raw_q = data.get("follow_up_questions")
        follow_up = (
            [str(q).strip() for q in raw_q if str(q).strip()][:3]
            if isinstance(raw_q, list) and raw_q
            else default_q
        )
        return UrgencyResult(
            level=level,
            message=message,
            red_flags=red_flags,
            uncertainty=uncertainty,
            emergency_number="112",
            bypassed_llm=False,
            follow_up_questions=[] if level == "critical" else follow_up,
            context_escalated=escalated,
        )
    except Exception:
        level_fb: UrgencyLevel = "critical" if red_flags else "moderate"
        level_fb, escalated = _apply_context_escalation(level_fb, raw_text, patient_context)
        if red_flags:
            level_fb = "critical"
        return UrgencyResult(
            level=level_fb,
            message=(
                "Call emergency services (112) immediately."
                if red_flags
                else "Unable to fully assess severity automatically; seek prompt medical evaluation if symptoms concern you."
            ),
            red_flags=red_flags,
            uncertainty="Automated assessment faced a parsing fallback; err on the side of caution.",
            emergency_number="112",
            bypassed_llm=False,
            follow_up_questions=[] if red_flags else default_q,
            context_escalated=escalated,
        )


def run_emergency_assessment(
    raw_text: str,
    symptom_analysis: Dict[str, Any],
    red_flags: List[str],
    patient_context: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Classify urgency; critical red flags bypass LLM processing immediately."""
    if red_flags:
        return UrgencyResult(
            level="critical",
            message=(
                "Potential life-threatening warning signs detected. Call emergency "
                "services (112 in India) immediately. Do not wait."
            ),
            red_flags=red_flags,
            uncertainty=(
                "Triggered by deterministic emergency red-flag rules prior to AI "
                "analysis to prevent any delay in seeking emergency care."
            ),
            emergency_number="112",
            bypassed_llm=True,
            follow_up_questions=[],
            context_escalated=False,
        ).model_dump()

    try:
        formatted = URGENCY_PROMPT.format_messages(
            role=URGENCY_AGENT_ROLE,
            goal=URGENCY_AGENT_GOAL,
            safety=URGENCY_SAFETY_INSTRUCTIONS,
            raw_text=raw_text,
            context_json=json.dumps(patient_context or {}),
            symptom_json=json.dumps(symptom_analysis),
            red_flags=json.dumps(red_flags),
        )
        prompt_text = "\n".join(str(m.content) for m in formatted)

        agent = build_urgency_crew_agent()
        task = Task(
            description=prompt_text,
            expected_output="Valid JSON object with keys level, message, uncertainty, and follow_up_questions.",
            agent=agent,
        )
        crew = Crew(
            agents=[agent],
            tasks=[task],
            process=Process.sequential,
            verbose=False,
        )
        crew_result = crew.kickoff()
        return _parse_urgency_json(
            str(crew_result),
            red_flags,
            raw_text=raw_text,
            symptom_analysis=symptom_analysis,
            patient_context=patient_context,
        ).model_dump()
    except Exception:
        try:
            llm = get_langchain_llm()
            messages = URGENCY_PROMPT.format_messages(
                role=URGENCY_AGENT_ROLE,
                goal=URGENCY_AGENT_GOAL,
                safety=URGENCY_SAFETY_INSTRUCTIONS,
                raw_text=raw_text,
                context_json=json.dumps(patient_context or {}),
                symptom_json=json.dumps(symptom_analysis),
                red_flags=json.dumps(red_flags),
            )
            ai_msg = llm.invoke(messages)
            return _parse_urgency_json(
                str(ai_msg.content),
                red_flags,
                raw_text=raw_text,
                symptom_analysis=symptom_analysis,
                patient_context=patient_context,
            ).model_dump()
        except Exception:
            return UrgencyResult(
                level="urgent",
                message=(
                    "Unable to complete automated urgency assessment reliably. "
                    "If symptoms feel severe or may be an emergency, call 112 now."
                ),
                red_flags=red_flags,
                uncertainty="Fallback conservative classification applied due to assessment error.",
                emergency_number="112",
                bypassed_llm=False,
                follow_up_questions=_default_follow_up_questions(raw_text, symptom_analysis),
            ).model_dump()
