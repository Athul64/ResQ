"""Specialist First-Aid Agent grounded strictly in ChromaDB retrieved documents."""

from __future__ import annotations

import json
import re
from typing import Any, Dict, List

from crewai import Agent, Crew, Process, Task
from langchain_core.prompts import ChatPromptTemplate

from graph.state import FirstAidResult, FirstAidSource
from tools.llm_provider import ensure_writable_crewai_env, get_crewai_llm, get_langchain_llm

ensure_writable_crewai_env()

FIRST_AID_AGENT_ROLE = "First-Aid Agent"
FIRST_AID_AGENT_GOAL = (
    "Provide simple, safe first-aid steps grounded strictly in retrieved ChromaDB "
    "medical knowledge documents, including source references, without inventing procedures."
)
FIRST_AID_AGENT_RESPONSIBILITIES = [
    "Use ONLY retrieved knowledge base passages to summarize safe first-aid steps.",
    "Include clear source citations (title, document, section) for every recommendation.",
    "Never invent medical procedures, unverified treatments, or medication dosages.",
    "Clearly state when reliable local guidance is unavailable and recommend professional help.",
]
FIRST_AID_SAFETY_INSTRUCTIONS = (
    "SAFETY RULES: Rely strictly on the Retrieved knowledge below. Do NOT invent steps, "
    "do NOT give medication dosages, and do NOT give instructions that could cause harm. "
    "Return strictly valid JSON with keys: steps (list[str]), warnings (list[str])."
)

FIRST_AID_PROMPT = ChatPromptTemplate.from_messages(
    [
        (
            "system",
            "You are the {role}. Goal: {goal}\n{safety}",
        ),
        (
            "human",
            "User symptoms: {raw_text}\n\n"
            "Retrieved knowledge:\n{retrieved_context}\n\n"
            "Instructions: Extract concise, actionable safe steps and warnings strictly "
            "from the retrieved knowledge above.",
        ),
    ]
)


def build_first_aid_crew_agent() -> Agent:
    """Create the CrewAI First-Aid specialist agent."""
    return Agent(
        role=FIRST_AID_AGENT_ROLE,
        goal=FIRST_AID_AGENT_GOAL,
        backstory=(
            "You are a careful first-aid educator who only relays verified steps from "
            "curated clinical reference drafts and refuses to speculate."
        ),
        llm=get_crewai_llm(),
        allow_delegation=False,
        verbose=False,
    )


def _extract_deterministic_steps(retrieved_docs: List[Dict[str, Any]]) -> FirstAidResult:
    steps: List[str] = []
    warnings: List[str] = []
    sources: List[FirstAidSource] = []
    seen_sources: set[str] = set()

    for doc in retrieved_docs:
        content = str(doc.get("content", ""))
        title = str(doc.get("title", "Medical Guidance"))
        document = str(doc.get("document", "unknown.md"))
        section = str(doc.get("section", "General"))
        src_key = f"{document}::{section}"
        if src_key not in seen_sources:
            seen_sources.add(src_key)
            sources.append(
                FirstAidSource(
                    title=title,
                    document=document,
                    section=section,
                    excerpt=content[:180].strip(),
                )
            )
        in_avoid = False
        for raw_line in content.splitlines():
            line = raw_line.strip()
            if line.lower().startswith("## what to avoid"):
                in_avoid = True
                continue
            if line.startswith("## "):
                in_avoid = False
                continue
            numbered = re.match(r"^\d+\.\s+(.+)$", line)
            bulleted = re.match(r"^[-*]\s+(.+)$", line)
            if numbered and numbered.group(1).strip() not in steps:
                steps.append(numbered.group(1).strip())
            elif bulleted and in_avoid and bulleted.group(1).strip() not in warnings:
                warnings.append(bulleted.group(1).strip())

    return FirstAidResult(
        steps=steps[:6],
        warnings=warnings[:4],
        sources=sources,
        grounded=bool(steps or sources),
    )


def run_first_aid_guidance(
    raw_text: str,
    retrieved_docs: List[Dict[str, Any]],
    bypass_llm: bool = False,
) -> Dict[str, Any]:
    """Generate first-aid guidance strictly grounded in retrieved ChromaDB docs."""
    if not retrieved_docs:
        return FirstAidResult(
            steps=[],
            warnings=[],
            sources=[],
            grounded=False,
            unavailable_reason=(
                "Reliable first-aid guidance for these specific symptoms is not "
                "available in the local knowledge base. Please seek professional "
                "medical assistance or call 112 if this may be an emergency."
            ),
        ).model_dump()

    base_result = _extract_deterministic_steps(retrieved_docs)

    # For critical red-flag fast-path, return grounded retrieved steps immediately without LLM delay.
    if bypass_llm:
        return base_result.model_dump()

    context_blocks = [
        f"[{d.get('title')} - {d.get('document')} ({d.get('section')})]\n{d.get('content')}"
        for d in retrieved_docs
    ]
    retrieved_context = "\n\n---\n\n".join(context_blocks)

    try:
        formatted = FIRST_AID_PROMPT.format_messages(
            role=FIRST_AID_AGENT_ROLE,
            goal=FIRST_AID_AGENT_GOAL,
            safety=FIRST_AID_SAFETY_INSTRUCTIONS,
            raw_text=raw_text,
            retrieved_context=retrieved_context,
        )
        prompt_text = "\n".join(str(m.content) for m in formatted)

        agent = build_first_aid_crew_agent()
        task = Task(
            description=prompt_text,
            expected_output="Valid JSON object with keys steps (list[str]) and warnings (list[str]).",
            agent=agent,
        )
        crew = Crew(
            agents=[agent],
            tasks=[task],
            process=Process.sequential,
            verbose=False,
        )
        crew_result = crew.kickoff()
        cleaned = str(crew_result).strip()
        if cleaned.startswith("```"):
            cleaned = cleaned.strip("`")
            if cleaned.lower().startswith("json"):
                cleaned = cleaned[4:].strip()
        parsed = json.loads(cleaned)
        steps = [str(s).strip() for s in parsed.get("steps", []) if str(s).strip()]
        warnings = [str(w).strip() for w in parsed.get("warnings", []) if str(w).strip()]
        if steps:
            return FirstAidResult(
                steps=steps[:6],
                warnings=warnings[:4] or base_result.warnings,
                sources=base_result.sources,
                grounded=True,
            ).model_dump()
    except Exception:
        try:
            llm = get_langchain_llm()
            messages = FIRST_AID_PROMPT.format_messages(
                role=FIRST_AID_AGENT_ROLE,
                goal=FIRST_AID_AGENT_GOAL,
                safety=FIRST_AID_SAFETY_INSTRUCTIONS,
                raw_text=raw_text,
                retrieved_context=retrieved_context,
            )
            ai_msg = llm.invoke(messages)
            parsed = json.loads(str(ai_msg.content))
            steps = [str(s).strip() for s in parsed.get("steps", []) if str(s).strip()]
            warnings = [str(w).strip() for w in parsed.get("warnings", []) if str(w).strip()]
            if steps:
                return FirstAidResult(
                    steps=steps[:6],
                    warnings=warnings[:4] or base_result.warnings,
                    sources=base_result.sources,
                    grounded=True,
                ).model_dump()
        except Exception:
            pass

    if not base_result.steps:
        return FirstAidResult(
            steps=[],
            warnings=[],
            sources=base_result.sources,
            grounded=False,
            unavailable_reason=(
                "Retrieved documents did not contain clear step-by-step instructions. "
                "Please contact a healthcare professional or call 112."
            ),
        ).model_dump()

    return base_result.model_dump()
