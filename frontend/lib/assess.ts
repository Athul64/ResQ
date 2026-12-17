export type UrgencyLevel = "critical" | "urgent" | "moderate" | "mild";

export interface PatientContext {
  age_group: "adult" | "child" | "elderly";
  pregnant: boolean;
  conditions: string[];
}

export interface TraceStep {
  step: string;
  label: string;
  detail: string;
  elapsed_ms: number;
  status: "ok" | "critical" | "fallback";
}

export interface UrgencyData {
  level: UrgencyLevel;
  message: string;
  red_flags: string[];
  uncertainty?: string;
  emergency_number?: string;
  bypassed_llm?: boolean;
  disclaimer?: string;
  follow_up_questions?: string[];
  context_escalated?: boolean;
  trace?: TraceStep[];
}

export interface FirstAidSource {
  title: string;
  document: string;
  section?: string | null;
  excerpt?: string;
}

export interface FirstAidData {
  steps: string[];
  warnings?: string[];
  sources: FirstAidSource[];
  grounded?: boolean;
  unavailable_reason?: string | null;
}

export interface HospitalItem {
  name: string;
  phone: string;
  lat: number;
  lng: number;
  distance_km: number;
  address: string;
  source?: "overpass" | "nominatim" | "mock";
  verified?: boolean;
  emergency_dept?: boolean;
  wheelchair?: string;
  operator_type?: string;
}

export type StreamEvent =
  | { type: "urgency"; data: UrgencyData }
  | { type: "first_aid"; data: FirstAidData }
  | { type: "hospitals"; data: HospitalItem[] }
  | { type: "trace"; data: TraceStep }
  | { type: "done"; data: null };

export interface TranscribeResponse {
  text: string;
  available: boolean;
  provider: string;
  message?: string;
}

export interface NearbyHospitalsResponse {
  lat: number | null;
  lng: number | null;
  location_label: string;
  hospitals: HospitalItem[];
  message?: string;
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

export const BACKEND_FAILURE_MESSAGE =
  "Unable to complete the assessment. If this may be an emergency, call 112 now.";

export async function streamAssessment(
  params: {
    text: string;
    lat?: number | null;
    lng?: number | null;
    context?: PatientContext | null;
  },
  callbacks: {
    onUrgency: (data: UrgencyData) => void;
    onFirstAid: (data: FirstAidData) => void;
    onHospitals: (data: HospitalItem[]) => void;
    onTrace?: (step: TraceStep) => void;
    onDone: () => void;
    onError: (message: string) => void;
  },
  signal?: AbortSignal
): Promise<void> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      return;
    }
    signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(`${API_BASE_URL}/assess`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: params.text,
        lat: params.lat ?? null,
        lng: params.lng ?? null,
        context: params.context ?? null,
      }),
      signal: controller.signal,
    });

    if (!response.ok || !response.body) {
      callbacks.onError(BACKEND_FAILURE_MESSAGE);
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    const dispatchEvent = (event: StreamEvent) => {
      if (event.type === "urgency") callbacks.onUrgency(event.data);
      else if (event.type === "first_aid") callbacks.onFirstAid(event.data);
      else if (event.type === "hospitals") callbacks.onHospitals(event.data);
      else if (event.type === "trace") callbacks.onTrace?.(event.data);
      else if (event.type === "done") callbacks.onDone();
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          dispatchEvent(JSON.parse(trimmed) as StreamEvent);
        } catch {
          // Ignore malformed partial chunks cleanly
        }
      }
    }

    if (buffer.trim()) {
      try {
        dispatchEvent(JSON.parse(buffer.trim()) as StreamEvent);
      } catch {
        // Ignore trailing malformed line
      }
    }
  } catch {
    if (!signal?.aborted) {
      callbacks.onError(BACKEND_FAILURE_MESSAGE);
    }
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function fetchNearbyHospitals(params: {
  lat?: number | null;
  lng?: number | null;
  query?: string;
}): Promise<NearbyHospitalsResponse> {
  const qs = new URLSearchParams();
  if (
    params.lat !== undefined &&
    params.lat !== null &&
    params.lng !== undefined &&
    params.lng !== null
  ) {
    qs.set("lat", String(params.lat));
    qs.set("lng", String(params.lng));
  } else if (params.query?.trim()) {
    qs.set("q", params.query.trim());
  }

  const response = await fetch(`${API_BASE_URL}/hospitals?${qs.toString()}`);
  if (!response.ok) {
    throw new Error("Hospital lookup failed");
  }
  return (await response.json()) as NearbyHospitalsResponse;
}

export async function transcribeAudioBlob(
  blob: Blob,
  filename = "symptoms.webm"
): Promise<TranscribeResponse> {
  const formData = new FormData();
  formData.append("file", blob, filename);

  const response = await fetch(`${API_BASE_URL}/transcribe`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error("Transcription request failed");
  }
  return (await response.json()) as TranscribeResponse;
}
