# ResQ – AI-Powered Medical Emergency Assistance System

> **"Intelligent Assistance When Every Second Matters."**

> **IMPORTANT MEDICAL DISCLAIMER:** ResQ is an **informational emergency-support prototype**, **not** a medical diagnostic system and **not** a replacement for professional medical care or ambulance services. If you or someone nearby may be experiencing a medical emergency, call **112** (in India) or your local emergency number immediately.

---

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [AI & Core Technology Integration](#ai--core-technology-integration)
4. [Project Structure & File Ownership](#project-structure--file-ownership)
5. [Installation & Setup](#installation--setup)
6. [Running the Application](#running-the-application)
7. [API Documentation](#api-documentation)
8. [Testing](#testing)
9. [Team Collaboration & GitHub Workflow](#team-collaboration--github-workflow)
10. [Known Limitations & Clinical Review Notes](#known-limitations--clinical-review-notes)
11. [Future Improvements](#future-improvements)

---

## Overview

ResQ helps users quickly assess medical symptoms using text or voice input during stressful situations:

- Accepts symptoms via **text** or **voice** (`MediaRecorder` + `/transcribe` + browser Speech Recognition fallback, editable before submitting).
- Runs **deterministic emergency red-flag rules** independently of any LLM to immediately catch life-threatening signs (chest pain, stroke signs, severe bleeding, difficulty breathing, unconsciousness, seizures, anaphylaxis, suspected poisoning, severe burns, suicidal intent/self-harm).
- Classifies urgency into four clearly labeled, color-coded levels: **Critical** (Red), **Urgent** (Orange), **Moderate** (Yellow), **Mild** (Green).
- Streams progressive results over **NDJSON** so urgency warnings appear before slower retrieval or hospital-search operations.
- Provides **evidence-grounded first-aid steps** retrieved from a local persistent **ChromaDB** medical knowledge base (with source citations and zero invented procedures or medication dosages).
- Locates nearby hospitals within ~10 km using **OpenStreetMap Overpass API** + **React Leaflet** (with a clearly labeled mock-data fallback when offline or unavailable).
- Keeps a zero-JS-dependency `<a href="tel:112">Call Emergency Services</a>` button accessible at all times, including during backend outages.

---

## Architecture

```
User
  │
  ▼
Next.js Frontend (Text / Voice Input + Streaming UI + React Leaflet Map)
  │
  ▼  (REST + NDJSON Streaming)
FastAPI Backend (/health, /assess, /transcribe)
  │
  ▼
LangGraph Workflow (Typed State, Conditional Red-Flag Routing, Parallel Fan-Out)
  │
  ▼
CrewAI Agents (Symptom Analysis, Emergency Assessment, First-Aid, Hospital Finder)
  │
  ▼
LangChain (Provider-Independent LLM, Prompts, Tools, Embeddings)
  │
  ├──► ChromaDB (Local Persistent Vector DB & Semantic Retrieval)
  └──► Hospital Search (OpenStreetMap Overpass API + Mock Fallback)
  │
  ▼
Streaming Results (NDJSON: urgency → first_aid / hospitals → done)
  │
  ▼
Next.js Frontend (Progressive Display + Clinical Disclaimers)
```

### LangGraph Execution Flow

1. **`red_flag_detection`**: Evaluates deterministic rules (`backend/graph/redflags.py`) in <1 ms.
2. **Conditional Routing**:
   - If a critical red flag is detected: bypasses LLM symptom/urgency nodes and jumps directly to `emergency_assessment` (immediately emitting `critical` urgency with `112`).
   - Otherwise: routes through `symptom_analysis` → `emergency_assessment`.
3. **Parallel Fan-Out**: After `urgency` is emitted to the stream, `first_aid_retrieval` and `hospital_search` execute concurrently.
4. **`final_response`**: Attaches mandatory medical disclaimers and completes the stream (`done`).

---

## AI & Core Technology Integration

| Technology | Role in ResQ | Key Modules |
|---|---|---|
| **AI Agents (4)** | Symptom Analysis, Emergency Assessment, First-Aid, Hospital Finder | `backend/agents/*.py` |
| **LangChain** | Provider-independent `BaseChatModel` (`openai`, `google`/`gemini`, or `ResQMockChatModel`), `ChatPromptTemplate`, `Embeddings`, `@tool`, `RecursiveCharacterTextSplitter` | `backend/tools/llm_provider.py`, `backend/knowledge/ingest.py`, `backend/tools/kb_retriever.py` |
| **LangGraph** | Typed `ResQState`, conditional red-flag bypass routing, parallel branches, fallback error handling, `astream` updates | `backend/graph/state.py`, `backend/graph/workflow.py` |
| **CrewAI** | Defines all 4 specialist `Agent`s, `Task`s, and `Crew` orchestration bridged to LangChain via `LangChainCrewLLM(BaseLLM)` | `backend/agents/crew.py`, `backend/agents/*_agent.py` |
| **ChromaDB** | Local persistent vector store (`backend/chroma_db/`) indexing 10 curated Markdown documents with semantic search & source citations | `backend/knowledge/ingest.py`, `backend/tools/kb_retriever.py` |

---

## Project Structure & File Ownership

```text
ResQ/
├── backend/                     # Python / FastAPI / AI orchestration
│   ├── main.py                  # FastAPI endpoints (/health, /assess, /transcribe)
│   ├── config.py                # Env settings & CrewAI local storage setup
│   ├── requirements.txt
│   ├── .env.example
│   ├── graph/
│   │   ├── state.py             # Typed LangGraph state & Pydantic schemas
│   │   ├── redflags.py          # Deterministic emergency red-flag detector
│   │   └── workflow.py          # LangGraph StateGraph & NDJSON streamer
│   ├── agents/
│   │   ├── symptom_agent.py     # Specialist Symptom Analysis Agent
│   │   ├── urgency_agent.py     # Specialist Emergency Assessment Agent
│   │   ├── first_aid_agent.py   # Specialist First-Aid Agent (KB-grounded)
│   │   ├── hospital_agent.py    # Specialist Hospital Finder Agent
│   │   └── crew.py              # CrewAI Crew coordination
│   ├── tools/
│   │   ├── llm_provider.py      # LangChain LLM factory & CrewAI BaseLLM bridge
│   │   ├── kb_retriever.py      # ChromaDB semantic retriever & LangChain tool
│   │   ├── maps_search.py       # OpenStreetMap Overpass search + mock fallback
│   │   └── speech.py            # Configurable STT transcription + fallback
│   ├── knowledge/
│   │   ├── docs/                # 10 Markdown guides (DRAFT - REQUIRES CLINICAL REVIEW)
│   │   └── ingest.py            # Splitter, embeddings & ChromaDB ingestion
│   └── tests/                   # Automated pytest suite
├── frontend/                    # Next.js / React / TypeScript / Tailwind / Leaflet
│   ├── app/
│   │   ├── page.tsx             # Main progressive emergency UI
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── SymptomInput.tsx     # Textarea, MediaRecorder, SpeechRecognition fallback
│   │   ├── UrgencyBanner.tsx    # Color + text urgency display
│   │   ├── FirstAidSteps.tsx    # Grounded steps, warnings & citations
│   │   ├── HospitalList.tsx     # Distance-sorted list with phone/directions
│   │   ├── HospitalMap.tsx      # Dynamic SSR-disabled map wrapper
│   │   ├── HospitalMapClient.tsx# React Leaflet + OpenStreetMap client map
│   │   └── EmergencyCallButton.tsx # Pure HTML <a href="tel:112"> emergency link
│   ├── lib/
│   │   └── assess.ts            # NDJSON stream parser & API client
│   ├── .env.example
│   └── package.json
├── README.md
└── .gitignore
```

---

## Installation & Setup

### Prerequisites
- **Python 3.11**
- **Node.js 20+** and **npm**

### 1. Backend Setup

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env` as needed:
- **`MOCK_LLM=true`** (default): Runs safely offline without paid LLM API keys using `ResQMockChatModel`.
- To use a live LLM, set `MOCK_LLM=false`, `LLM_PROVIDER` (`openai` or `google`), `LLM_MODEL`, and `LLM_API_KEY`.
- To enable server audio transcription, set `SPEECH_TO_TEXT_PROVIDER` (`openai` or `groq`) and `SPEECH_TO_TEXT_API_KEY`.

Ingest the medical knowledge base into ChromaDB:

```powershell
$env:PYTHONPATH="."
.\.venv\Scripts\python.exe knowledge\ingest.py
```

### 2. Frontend Setup

```powershell
cd frontend
npm install
copy .env.example .env.local
```

Ensure `NEXT_PUBLIC_API_URL=http://localhost:8000` is set in `frontend/.env.local`.

---

## Running the Application

Start both servers in separate terminals:

**Terminal 1 — Backend (FastAPI + Uvicorn):**
```powershell
cd backend
.\.venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8000 --reload
```

**Terminal 2 — Frontend (Next.js):**
```powershell
cd frontend
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## API Documentation

### `GET /health`
Returns backend readiness, active LLM mode, STT provider, and specialist agent profiles.

### `POST /assess`
**Request body:**
```json
{
  "text": "I have chest pain and sweating",
  "lat": 10.0,
  "lng": 76.0
}
```
`lat` and `lng` are optional.

**Response:** `application/x-ndjson` stream (one JSON object per line, `urgency` always emitted first):
```json
{"type": "urgency", "data": {"level": "critical", "message": "Potential life-threatening warning signs detected. Call emergency services (112 in India) immediately. Do not wait.", "red_flags": ["Chest pain"], "emergency_number": "112", "bypassed_llm": true}}
{"type": "first_aid", "data": {"steps": [...], "warnings": [...], "sources": [{"title": "...", "document": "...", "section": "..."}], "grounded": true}}
{"type": "hospitals", "data": [{"name": "...", "phone": "", "lat": 10.012, "lng": 76.008, "distance_km": 1.6, "address": "...", "source": "mock", "verified": false}]}
{"type": "done", "data": null}
```

### `POST /transcribe`
Accepts `multipart/form-data` with field `file` (audio recording).
Returns:
```json
{
  "text": "Recognised speech",
  "available": true,
  "provider": "openai",
  "message": ""
}
```
When `SPEECH_TO_TEXT_API_KEY` is unconfigured or the service is unavailable, returns `available: false` with `text: ""` and a clear fallback message.

---

## Testing

**Backend tests (pytest):**
```powershell
$env:PYTHONPATH="backend"
backend\.venv\Scripts\python.exe -m pytest backend\tests -v
```

**Frontend checks (typecheck & build):**
```powershell
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

---

## Team Collaboration & GitHub Workflow

- **Clear Boundaries:** Backend (`backend/graph/`, `backend/agents/`, `backend/tools/`, `backend/knowledge/`) and frontend (`frontend/components/`, `frontend/lib/`, `frontend/app/`) are cleanly separated along the documented NDJSON API contract.
- **Keep `main` Stable:** Never push unreviewed breaking changes directly to `main`.
- **Feature Branches:**
  ```bash
  git checkout main
  git pull origin main
  git checkout -b feat/<module>-<short-description>
  ```
- **Pull Requests:** Run `pytest` and `npm run typecheck && npm run build` locally before opening a PR. Describe API contract impacts and test evidence in the PR description.
- **Secrets Hygiene:** Never commit `.env`, `.env.local`, API keys, `.venv/`, `node_modules/`, or `backend/chroma_db/` (all excluded in `.gitignore`).

---

## Known Limitations & Clinical Review Notes

- **Clinical Review Required:** Every document in `backend/knowledge/docs/` is marked **`DRAFT - REQUIRES CLINICAL REVIEW`** and must be reviewed and approved by qualified clinicians before any real-world deployment.
- **Not a Diagnostic Tool:** ResQ cannot diagnose illnesses, interpret lab/vital signs, or replace emergency dispatchers or physicians.
- **Offline Mock Modes:** Without paid API keys, `MOCK_LLM=true` uses deterministic mock responses (`ResQMockChatModel`) and `LocalMedicalEmbeddings` uses offline deterministic vector hashing rather than neural embeddings.
- **Hospital Data:** Live Overpass API availability depends on external OpenStreetMap servers and community tag completeness. Mock hospital entries are explicitly marked unverified (`verified: false`) and never fabricate phone numbers or opening hours.
- **Voice Transcription:** Server-side transcription requires `SPEECH_TO_TEXT_API_KEY`; otherwise the UI relies on browser Speech Recognition (where supported) or manual text entry.

---

## Future Improvements

- Clinical review & sign-off workflow for expanding the first-aid knowledge base.
- Multilingual symptom input and localized regional emergency numbers beyond India (`112`).
- Optional neural sentence-transformer local embeddings or cached ONNX runtime model for richer semantic matching offline.
- Frontend automated component & end-to-end Playwright test suite.
