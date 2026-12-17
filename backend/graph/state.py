"""Typed LangGraph state and structured domain models for ResQ."""

import operator
from typing import Annotated, Any, Dict, List, Literal, Optional, TypedDict
from pydantic import BaseModel, Field

UrgencyLevel = Literal["critical", "urgent", "moderate", "mild"]


class SymptomAnalysisResult(BaseModel):
    """Structured symptom details extracted from user input."""

    summary: str = Field(default="", description="Concise neutral summary of reported symptoms.")
    symptoms: List[str] = Field(default_factory=list, description="Extracted symptom terms.")
    duration: Optional[str] = Field(default=None, description="Reported symptom duration if stated.")
    severity_stated: Optional[str] = Field(default=None, description="Severity reported by the user.")
    affected_area: Optional[str] = Field(default=None, description="Body area or system mentioned.")
    uncertainty_notes: List[str] = Field(
        default_factory=list,
        description="Missing details or ambiguities that should be communicated clearly.",
    )


class PatientContext(BaseModel):
    """Optional high-risk patient context modifiers."""

    age_group: Literal["adult", "child", "elderly"] = "adult"
    pregnant: bool = False
    conditions: List[str] = Field(default_factory=list)


class UrgencyResult(BaseModel):
    """Urgency classification payload streamed to the frontend."""

    level: UrgencyLevel
    message: str
    red_flags: List[str] = Field(default_factory=list)
    uncertainty: str = ""
    emergency_number: str = "112"
    bypassed_llm: bool = False
    follow_up_questions: List[str] = Field(default_factory=list)
    context_escalated: bool = False
    trace: List[Dict[str, Any]] = Field(default_factory=list)


class FirstAidSource(BaseModel):
    """Citation for a retrieved medical knowledge chunk."""

    title: str
    document: str
    section: Optional[str] = None
    excerpt: str = ""


class FirstAidResult(BaseModel):
    """Evidence-grounded first-aid instructions and references."""

    steps: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    sources: List[FirstAidSource] = Field(default_factory=list)
    grounded: bool = False
    unavailable_reason: Optional[str] = None


class HospitalRecord(BaseModel):
    """Nearby hospital entry returned by the hospital finder."""

    name: str
    phone: str = ""
    lat: float
    lng: float
    distance_km: float
    address: str = ""
    source: Literal["overpass", "nominatim", "mock"] = "mock"
    verified: bool = False
    emergency_dept: bool = False
    wheelchair: str = ""
    operator_type: str = ""


class ResQState(TypedDict, total=False):
    """Shared typed state passed across LangGraph nodes."""

    # Inputs
    raw_text: str
    lat: Optional[float]
    lng: Optional[float]
    patient_context: Dict[str, Any]

    # Deterministic safety checks
    deterministic_red_flags: List[str]
    is_critical_red_flag: bool

    # Agent & tool outputs
    symptom_analysis: Dict[str, Any]
    urgency: Dict[str, Any]
    retrieved_docs: List[Dict[str, Any]]
    first_aid: Dict[str, Any]
    hospitals: List[Dict[str, Any]]

    # Diagnostics & execution trace
    crew_invoked: bool
    agents_trace: Annotated[List[str], operator.add]
    pipeline_trace: Annotated[List[Dict[str, Any]], operator.add]
    errors: Annotated[List[str], operator.add]
    disclaimer: str
