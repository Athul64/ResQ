"""Provider-independent LangChain LLM factory and CrewAI BaseLLM bridge."""

from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from langchain_core.outputs import ChatGeneration, ChatResult

from config import ensure_writable_crewai_env, get_settings

ensure_writable_crewai_env()

from crewai import BaseLLM  # noqa: E402


class ResQMockChatModel(BaseChatModel):
    """Deterministic LangChain ChatModel used when MOCK_LLM=true or no API key is set."""

    model_name: str = "resq-mock-chat"

    @property
    def _llm_type(self) -> str:
        return "resq-mock"

    def _generate(
        self,
        messages: List[BaseMessage],
        stop: Optional[List[str]] = None,
        run_manager: Any = None,
        **kwargs: Any,
    ) -> ChatResult:
        combined = "\n".join(str(m.content) for m in messages)
        lowered = combined.lower()

        if "symptom analysis agent" in lowered or "extract structured symptom" in lowered:
            payload = self._mock_symptom_analysis(combined)
            text = json.dumps(payload)
        elif "emergency assessment agent" in lowered or "classify urgency" in lowered:
            payload = self._mock_urgency_assessment(combined)
            text = json.dumps(payload)
        elif "first-aid agent" in lowered or "retrieved knowledge" in lowered:
            payload = self._mock_first_aid(combined)
            text = json.dumps(payload)
        elif "hospital finder agent" in lowered or "nearby hospitals" in lowered:
            payload = {
                "guidance": (
                    "Review the nearby hospital list and map. Call 112 if symptoms worsen "
                    "or if safe transport is unavailable."
                )
            }
            text = json.dumps(payload)
        else:
            text = json.dumps(
                {
                    "note": "Mock LLM response generated safely without external API call.",
                    "disclaimer": "Not a medical diagnosis. Seek professional care if needed.",
                }
            )

        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=text))])

    @staticmethod
    def _extract_user_input(prompt: str) -> str:
        match = re.search(r"User input:\s*(.+)", prompt, re.IGNORECASE | re.DOTALL)
        if match:
            segment = match.group(1).strip().splitlines()[0]
            return segment.strip()
        return prompt.strip()

    def _mock_symptom_analysis(self, prompt: str) -> Dict[str, Any]:
        user_text = self._extract_user_input(prompt)
        lowered = user_text.lower()

        duration_match = re.search(
            r"\bfor\s+(\d+\s+(?:minute|minutes|hour|hours|day|days|week|weeks))\b",
            lowered,
        )
        duration = duration_match.group(1) if duration_match else None

        severity = None
        for word in ("severe", "intense", "moderate", "mild", "slight", "worsening"):
            if re.search(rf"\b{word}\b", lowered):
                severity = word
                break

        known_terms = (
            "fever",
            "headache",
            "cough",
            "sore throat",
            "vomiting",
            "nausea",
            "dizziness",
            "fainting",
            "burn",
            "sprain",
            "ankle",
            "fracture",
            "swelling",
            "rash",
            "cut",
            "bleeding",
            "pain",
            "fatigue",
            "dehydration",
            "heat",
            "choking",
        )
        symptoms = [term for term in known_terms if term in lowered]
        if not symptoms and user_text:
            symptoms = [user_text[:80]]

        uncertainty_notes = []
        if duration is None:
            uncertainty_notes.append("Symptom duration was not specified.")
        if severity is None:
            uncertainty_notes.append("Symptom intensity/severity was not explicitly stated.")

        return {
            "summary": f"User reported: {user_text[:220]}",
            "symptoms": symptoms,
            "duration": duration,
            "severity_stated": severity,
            "affected_area": None,
            "uncertainty_notes": uncertainty_notes,
        }

    def _mock_urgency_assessment(self, prompt: str) -> Dict[str, Any]:
        lowered = prompt.lower()
        urgent_keywords = (
            "high fever",
            "persistent vomiting",
            "fracture",
            "broken bone",
            "deformed",
            "deep cut",
            "severe pain",
            "head injury",
            "fainted",
            "fainting",
            "heat exhaustion",
            "allergic",
            "dehydration",
        )
        moderate_keywords = (
            "fever",
            "sprain",
            "twisted",
            "swelling",
            "burn",
            "blister",
            "persistent cough",
            "earache",
            "vomiting",
            "dizzy",
        )
        if any(k in lowered for k in urgent_keywords):
            return {
                "level": "urgent",
                "message": (
                    "Your symptoms may need prompt in-person medical attention today. "
                    "Visit an urgent care clinic or emergency department soon, and call 112 if symptoms worsen."
                ),
                "uncertainty": (
                    "Automated preliminary triage cannot replace a clinical exam; "
                    "seek immediate emergency care if red-flag symptoms develop."
                ),
            }
        if any(k in lowered for k in moderate_keywords):
            return {
                "level": "moderate",
                "message": (
                    "Monitor your symptoms closely and arrange a medical evaluation with a clinician. "
                    "Seek urgent care or call 112 if symptoms escalate."
                ),
                "uncertainty": (
                    "Symptom severity can evolve over time and cannot be fully verified without a medical evaluation."
                ),
            }
        return {
            "level": "mild",
            "message": (
                "Reported symptoms appear mild based on limited text information. "
                "Rest, monitor carefully, and consult a healthcare professional if symptoms persist or worsen."
            ),
            "uncertainty": (
                "Text-only preliminary assessment has limited context and is not a medical diagnosis."
            ),
        }

    def _mock_first_aid(self, prompt: str) -> Dict[str, Any]:
        # Extract numbered or bulleted safe lines strictly from retrieved context block
        context_match = re.search(
            r"Retrieved knowledge:\s*(.+?)(?:\n\nInstructions:|\Z)",
            prompt,
            re.DOTALL | re.IGNORECASE,
        )
        context_text = context_match.group(1) if context_match else prompt
        steps: List[str] = []
        warnings: List[str] = []
        in_avoid = False
        for raw_line in context_text.splitlines():
            line = raw_line.strip()
            if line.lower().startswith("## what to avoid"):
                in_avoid = True
                continue
            if line.startswith("## "):
                in_avoid = False
                continue
            numbered = re.match(r"^\d+\.\s+(.+)$", line)
            bulleted = re.match(r"^[-*]\s+(.+)$", line)
            if numbered:
                steps.append(numbered.group(1).strip())
            elif bulleted and in_avoid:
                warnings.append(bulleted.group(1).strip())
        return {
            "steps": steps[:6],
            "warnings": warnings[:4],
        }


def get_langchain_llm() -> BaseChatModel:
    """Create the configured LangChain chat model with automatic safe mock fallback."""
    settings = get_settings()
    if settings.use_mock_llm:
        return ResQMockChatModel()

    provider = settings.llm_provider.strip().lower()
    model = settings.llm_model.strip() or "gpt-4o-mini"
    api_key = settings.llm_api_key.strip()

    try:
        if provider == "openai":
            from langchain_openai import ChatOpenAI

            return ChatOpenAI(
                model=model,
                api_key=api_key,
                temperature=0.1,
                timeout=15,
            )
        if provider == "groq":
            from langchain_openai import ChatOpenAI

            return ChatOpenAI(
                model=model,
                api_key=api_key,
                base_url="https://api.groq.com/openai/v1",
                temperature=0.1,
                timeout=15,
            )
        if provider in {"google", "gemini"}:
            from langchain_google_genai import ChatGoogleGenerativeAI

            return ChatGoogleGenerativeAI(
                model=model,
                google_api_key=api_key,
                temperature=0.1,
            )
    except Exception:
        return ResQMockChatModel()

    return ResQMockChatModel()


class LangChainCrewLLM(BaseLLM):
    """CrewAI BaseLLM implementation backed by a LangChain BaseChatModel."""

    def __init__(
        self,
        chat_model: Optional[BaseChatModel] = None,
        model: Optional[str] = None,
    ) -> None:
        settings = get_settings()
        resolved_model = model or settings.llm_model or "resq-langchain"
        super().__init__(model=resolved_model, temperature=0.1)
        self._chat_model = chat_model or get_langchain_llm()

    def call(
        self,
        messages: str | List[Dict[str, Any]],
        tools: Optional[List[Dict[str, Any]]] = None,
        callbacks: Optional[List[Any]] = None,
        available_functions: Optional[Dict[str, Any]] = None,
        from_task: Any = None,
        from_agent: Any = None,
        response_model: Any = None,
    ) -> str:
        lc_messages: List[BaseMessage] = []
        if isinstance(messages, str):
            lc_messages.append(HumanMessage(content=messages))
        else:
            for msg in messages:
                role = str(msg.get("role", "user")).lower()
                content = str(msg.get("content", ""))
                if role == "system":
                    lc_messages.append(SystemMessage(content=content))
                elif role == "assistant":
                    lc_messages.append(AIMessage(content=content))
                else:
                    lc_messages.append(HumanMessage(content=content))

        response = self._chat_model.invoke(lc_messages)
        return str(response.content)


def get_crewai_llm() -> LangChainCrewLLM:
    """Return a CrewAI-compatible LLM powered by LangChain."""
    return LangChainCrewLLM()
