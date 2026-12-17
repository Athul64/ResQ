"""CrewAI specialist team definition and coordination helpers for ResQ."""

from __future__ import annotations

from typing import Any, Dict, List

from crewai import Crew, Process, Task

from agents.first_aid_agent import build_first_aid_crew_agent
from agents.hospital_agent import build_hospital_crew_agent
from agents.symptom_agent import build_symptom_crew_agent
from agents.urgency_agent import build_urgency_crew_agent
from tools.llm_provider import ensure_writable_crewai_env

ensure_writable_crewai_env()


def get_specialist_agents() -> Dict[str, Any]:
    """Instantiate and return all four specialist CrewAI agents."""
    return {
        "symptom": build_symptom_crew_agent(),
        "urgency": build_urgency_crew_agent(),
        "first_aid": build_first_aid_crew_agent(),
        "hospital": build_hospital_crew_agent(),
    }


def build_assessment_crew(raw_text: str, retrieved_context: str = "") -> Crew:
    """Build a coordinated multi-agent CrewAI Crew for non-critical assessments."""
    agents = get_specialist_agents()

    symptom_task = Task(
        description=(
            "Symptom Analysis Agent: Extract structured symptom details from the "
            f"following user input without diagnosing.\nUser input: {raw_text}"
        ),
        expected_output="JSON with summary, symptoms, duration, severity_stated, affected_area, uncertainty_notes.",
        agent=agents["symptom"],
    )
    urgency_task = Task(
        description=(
            "Emergency Assessment Agent: Classify urgency (critical, urgent, moderate, mild) "
            f"and explain uncertainty.\nUser input: {raw_text}"
        ),
        expected_output="JSON with level, message, uncertainty.",
        agent=agents["urgency"],
        context=[symptom_task],
    )
    first_aid_task = Task(
        description=(
            "First-Aid Agent: Summarize safe steps strictly from the retrieved knowledge.\n"
            f"Retrieved knowledge:\n{retrieved_context or 'None retrieved.'}"
        ),
        expected_output="JSON with steps and warnings.",
        agent=agents["first_aid"],
        context=[symptom_task],
    )

    return Crew(
        agents=[agents["symptom"], agents["urgency"], agents["first_aid"], agents["hospital"]],
        tasks=[symptom_task, urgency_task, first_aid_task],
        process=Process.sequential,
        verbose=False,
    )


def list_agent_profiles() -> List[Dict[str, str]]:
    """Return metadata describing all four specialist agents."""
    agents = get_specialist_agents()
    return [
        {"key": key, "role": agent.role, "goal": agent.goal}
        for key, agent in agents.items()
    ]
