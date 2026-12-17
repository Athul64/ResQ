"""Specialist Hospital Finder Agent backed by CrewAI and OpenStreetMap tools."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from crewai import Agent, Crew, Process, Task

from tools.llm_provider import ensure_writable_crewai_env, get_crewai_llm
from tools.maps_search import search_nearby_hospitals

ensure_writable_crewai_env()

HOSPITAL_AGENT_ROLE = "Hospital Finder Agent"
HOSPITAL_AGENT_GOAL = (
    "Find nearby hospitals from OpenStreetMap data, sort them by distance, and "
    "never fabricate phone numbers or claim unverified opening status."
)
HOSPITAL_AGENT_RESPONSIBILITIES = [
    "Process optional latitude and longitude coordinates safely.",
    "Query nearby hospitals within approximately 10 km using OpenStreetMap Overpass API.",
    "Return sorted distances, coordinates, addresses, and verified phone numbers only.",
    "Provide a transparent mock-data fallback when external map lookup is unavailable.",
]
HOSPITAL_SAFETY_INSTRUCTIONS = (
    "SAFETY RULES: Never invent hospital phone numbers. Never claim an unverified "
    "hospital is currently open. Clearly distinguish mock fallback entries from live data."
)


def build_hospital_crew_agent() -> Agent:
    """Create the CrewAI Hospital Finder specialist agent."""
    return Agent(
        role=HOSPITAL_AGENT_ROLE,
        goal=HOSPITAL_AGENT_GOAL,
        backstory=(
            "You are an emergency logistics coordinator responsible for locating nearby "
            "hospitals accurately without fabricating contact details."
        ),
        llm=get_crewai_llm(),
        allow_delegation=False,
        verbose=False,
    )


async def run_hospital_search(
    lat: Optional[float],
    lng: Optional[float],
    run_crew_summary: bool = False,
) -> List[Dict[str, Any]]:
    """Find nearby hospitals asynchronously and optionally summarize via CrewAI."""
    hospitals = await search_nearby_hospitals(lat=lat, lng=lng)

    if run_crew_summary and hospitals:
        try:
            agent = build_hospital_crew_agent()
            task = Task(
                description=(
                    f"Nearby hospitals found count={len(hospitals)} near ({lat}, {lng}). "
                    f"{HOSPITAL_SAFETY_INSTRUCTIONS} Confirm hospital list ordering by distance."
                ),
                expected_output="Brief confirmation string.",
                agent=agent,
            )
            crew = Crew(
                agents=[agent],
                tasks=[task],
                process=Process.sequential,
                verbose=False,
            )
            crew.kickoff()
        except Exception:
            pass

    return hospitals
