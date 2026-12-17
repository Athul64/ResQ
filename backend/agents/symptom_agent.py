"""Specialist Symptom Analysis Agent backed by LangChain and CrewAI."""

from __future__ import annotations

import json
from typing import Any, Dict

from crewai import Agent, Crew, Process, Task
from langchain_core.prompts import ChatPromptTemplate

from graph.state import SymptomAnalysisResult
from tools.llm_provider import ensure_writable_crewai_env, get_crewai_llm, get_langchain_llm

ensure_writable_crewai_env()

SYMPTOM_AGENT_ROLE = "Symptom Analysis Agent"
SYMPTOM_AGENT_GOAL = (
    "Understand user-reported symptoms, extract key symptom terms, duration, and "
    "stated severity into a structured format without making any medical diagnosis."
)
SYMPTOM_AGENT_RESPONSIBILITIES = [
    "Understand user-reported symptoms accurately from raw text or speech transcript.",
    "Extract primary symptom terms, duration, stated severity, and affected body area.",
    "Identify missing details or ambiguities as uncertainty notes.",
    "Avoid diagnosing conditions or recommending medications or dosages.",
]
SYMPTOM_SAFETY_INSTRUCTIONS = (
    "SAFETY RULES: Do NOT diagnose any disease or condition. Do NOT suggest medication "
    "names or dosages. Return strictly valid JSON matching the requested schema."
)

SYMPTOM_PROMPT = ChatPromptTemplate.from_messages(
    [
        (
            "system",
            "You are the {role}. Goal: {goal}\n{safety}\n"
            "Return ONLY valid JSON with keys: summary (str), symptoms (list[str]), "
            "duration (str|null), severity_stated (str|null), affected_area (str|null), "
            "uncertainty_notes (list[str]).",
        ),
        ("human", "Extract structured symptom information.\nUser input: {raw_text}"),
    ]
)


def build_symptom_crew_agent() -> Agent:
    """Create the CrewAI Symptom Analysis specialist agent."""
    return Agent(
        role=SYMPTOM_AGENT_ROLE,
        goal=SYMPTOM_AGENT_GOAL,
        backstory=(
            "You are a cautious medical-triage intake specialist trained to structure "
            "patient-reported symptoms objectively without diagnosing."
        ),
        llm=get_crewai_llm(),
        allow_delegation=False,
        verbose=False,
    )


def _parse_symptom_json(raw_output: str, raw_text: str) -> SymptomAnalysisResult:
    try:
        cleaned = raw_output.strip()
        if cleaned.startswith("```"):
            cleaned = cleaned.strip("`")
            if cleaned.lower().startswith("json"):
                cleaned = cleaned[4:].strip()
        data = json.loads(cleaned)
        return SymptomAnalysisResult(**data)
    except Exception:
        return SymptomAnalysisResult(
            summary=f"User reported: {raw_text[:200]}",
            symptoms=[raw_text[:80]] if raw_text.strip() else [],
            uncertainty_notes=["Structured symptom parsing fell back to raw description."],
        )


def run_symptom_analysis(raw_text: str) -> Dict[str, Any]:
    """Run the CrewAI + LangChain Symptom Analysis Agent with safe fallback."""
    try:
        formatted = SYMPTOM_PROMPT.format_messages(
            role=SYMPTOM_AGENT_ROLE,
            goal=SYMPTOM_AGENT_GOAL,
            safety=SYMPTOM_SAFETY_INSTRUCTIONS,
            raw_text=raw_text,
        )
        prompt_text = "\n".join(str(m.content) for m in formatted)

        agent = build_symptom_crew_agent()
        task = Task(
            description=prompt_text,
            expected_output=(
                "Valid JSON object containing summary, symptoms, duration, "
                "severity_stated, affected_area, and uncertainty_notes."
            ),
            agent=agent,
        )
        crew = Crew(
            agents=[agent],
            tasks=[task],
            process=Process.sequential,
            verbose=False,
        )
        crew_result = crew.kickoff()
        parsed = _parse_symptom_json(str(crew_result), raw_text)
        return parsed.model_dump()
    except Exception:
        # Fallback directly to LangChain LLM if CrewAI execution raises unexpectedly.
        try:
            llm = get_langchain_llm()
            messages = SYMPTOM_PROMPT.format_messages(
                role=SYMPTOM_AGENT_ROLE,
                goal=SYMPTOM_AGENT_GOAL,
                safety=SYMPTOM_SAFETY_INSTRUCTIONS,
                raw_text=raw_text,
            )
            ai_msg = llm.invoke(messages)
            return _parse_symptom_json(str(ai_msg.content), raw_text).model_dump()
        except Exception:
            return SymptomAnalysisResult(
                summary=f"User reported: {raw_text[:200]}",
                symptoms=[raw_text[:80]] if raw_text.strip() else [],
                uncertainty_notes=["Symptom analysis encountered an error; please seek clinical review."],
            ).model_dump()
