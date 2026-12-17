"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, Mic, Search, Square } from "lucide-react";
import { transcribeAudioBlob, type PatientContext } from "@/lib/assess";

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  0: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResult>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface WindowWithSpeech extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

const DEMO_SCENARIOS = [
  { label: "Chest pain & sweating", text: "I have severe chest pain and sweating" },
  { label: "Small burn on finger", text: "I touched a hot pan and got a small burn on my finger" },
  { label: "Severe allergic swelling", text: "Throat swelling and trouble breathing after bee sting" },
  { label: "Fainting / dizzy", text: "Person fainted and feels dizzy and weak" },
];

interface SymptomInputProps {
  text: string;
  onTextChange: (next: string) => void;
  onSubmit: () => void;
  isAssessing: boolean;
  locationState: {
    lat: number | null;
    lng: number | null;
    status: "idle" | "locating" | "granted" | "denied" | "unsupported" | "demo";
  };
  onRequestLocation: () => void;
  onUseDemoLocation?: () => void;
  context: PatientContext;
  onContextChange: (next: PatientContext) => void;
}

export function SymptomInput({
  text,
  onTextChange,
  onSubmit,
  isAssessing,
  locationState,
  onRequestLocation,
  onUseDemoLocation,
  context,
  onContextChange,
}: SymptomInputProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const browserTranscriptRef = useRef<string>("");
  const currentTextRef = useRef<string>(text);

  useEffect(() => {
    currentTextRef.current = text;
  }, [text]);

  useEffect(() => {
    return () => {
      try {
        speechRecRef.current?.stop();
      } catch {
        // Ignore cleanup stop errors
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const appendRecognizedText = (spoken: string) => {
    const cleanSpoken = spoken.trim();
    if (!cleanSpoken) return;
    const existing = currentTextRef.current.trim();
    const combined = existing ? `${existing} ${cleanSpoken}` : cleanSpoken;
    onTextChange(combined);
  };

  const startVoiceInput = async () => {
    setVoiceMessage(null);
    browserTranscriptRef.current = "";

    const win = window as WindowWithSpeech;
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = "en-US";
        rec.onresult = (event) => {
          const collected: string[] = [];
          for (let i = 0; i < event.results.length; i += 1) {
            const res = event.results[i];
            if (res?.[0]?.transcript) {
              collected.push(res[0].transcript);
            }
          }
          browserTranscriptRef.current = collected.join(" ").trim();
        };
        rec.onerror = () => {
          // Handled via MediaRecorder / backend /transcribe or final status
        };
        rec.start();
        speechRecRef.current = rec;
      } catch {
        speechRecRef.current = null;
      }
    }

    if (navigator.mediaDevices && typeof MediaRecorder !== "undefined") {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        chunksRef.current = [];
        const recorder = new MediaRecorder(stream);

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            chunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          setIsRecording(false);
          stream.getTracks().forEach((t) => t.stop());
          streamRef.current = null;

          try {
            speechRecRef.current?.stop();
          } catch {
            // Ignore stop error
          }

          const audioBlob = new Blob(chunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });

          setIsTranscribing(true);
          try {
            const res = await transcribeAudioBlob(audioBlob);
            if (res.available && res.text.trim()) {
              appendRecognizedText(res.text);
              setVoiceMessage(
                "Speech recognized. Review or edit the text below before submitting."
              );
            } else if (browserTranscriptRef.current) {
              appendRecognizedText(browserTranscriptRef.current);
              setVoiceMessage(
                "Recognized via browser speech input. Review or edit before submitting."
              );
            } else {
              setVoiceMessage(
                res.message ||
                  "Speech transcription is unavailable. Please type your symptoms directly."
              );
            }
          } catch {
            if (browserTranscriptRef.current) {
              appendRecognizedText(browserTranscriptRef.current);
              setVoiceMessage(
                "Recognized via browser speech input. Review or edit before submitting."
              );
            } else {
              setVoiceMessage(
                "Unable to reach transcription service. Please type your symptoms directly."
              );
            }
          } finally {
            setIsTranscribing(false);
          }
        };

        mediaRecorderRef.current = recorder;
        recorder.start();
        setIsRecording(true);
        return;
      } catch {
        // Fall through to SpeechRecognition-only or clear error
      }
    }

    if (speechRecRef.current) {
      setIsRecording(true);
      setVoiceMessage(
        "Listening with browser speech recognition... Click Stop when finished."
      );
      return;
    }

    setVoiceMessage(
      "Microphone or voice recording is unavailable in this browser. Please type your symptoms below."
    );
  };

  const stopVoiceInput = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
      return;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // Ignore
      }
      setIsRecording(false);
      if (browserTranscriptRef.current) {
        appendRecognizedText(browserTranscriptRef.current);
        setVoiceMessage(
          "Recognized via browser speech input. Review or edit before submitting."
        );
      } else {
        setVoiceMessage("No speech was captured. Please type your symptoms directly.");
      }
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || isAssessing) return;
    onSubmit();
  };

  const toggleCondition = (cond: string) => {
    const exists = context.conditions.includes(cond);
    onContextChange({
      ...context,
      conditions: exists
        ? context.conditions.filter((c) => c !== cond)
        : [...context.conditions, cond],
    });
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      className="animate-fade-up-delay flex w-full flex-col justify-between rounded-[2rem] border border-[#2D3B42]/10 bg-white/95 p-6 shadow-xl shadow-[#2D3B42]/5 sm:rounded-[2.5rem] sm:p-7"
    >
      <div className="flex flex-1 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="symptom-textarea"
            className="text-base font-bold tracking-tight text-[#2D3B42] sm:text-lg"
          >
            Describe Symptoms{" "}
            <span className="font-serif text-xl italic font-normal text-[#EF4623]">
              (text or voice)
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRequestLocation}
              className="inline-flex items-center gap-1.5 rounded-[30px] border border-[#2D3B42]/15 bg-[#FDF1EE] px-3.5 py-1.5 text-xs font-semibold text-[#2D3B42] shadow-lg shadow-[#EF4623]/20 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:bg-[#f9e4de]"
            >
              <MapPin className="h-3.5 w-3.5 text-[#EF4623]" aria-hidden="true" />
              {locationState.status === "granted" && "Location active"}
              {locationState.status === "demo" && "Demo location (Kochi)"}
              {locationState.status === "locating" && "Locating..."}
              {locationState.status === "denied" && "Location denied (retry)"}
              {locationState.status === "unsupported" && "Location unsupported"}
              {locationState.status === "idle" && "Share location"}
            </button>

            {onUseDemoLocation &&
              (locationState.status === "denied" ||
                locationState.status === "unsupported" ||
                locationState.status === "idle") && (
                <button
                  type="button"
                  onClick={onUseDemoLocation}
                  className="rounded-[30px] border border-[#EF4623]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#EF4623] hover:bg-[#FDF1EE]"
                >
                  Use Demo Location
                </button>
              )}
          </div>
        </div>

        {/* Quick demo presets */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#2D3B42]/55">
            Quick examples:
          </span>
          {DEMO_SCENARIOS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onTextChange(preset.text)}
              className="rounded-[30px] border border-[#2D3B42]/10 bg-[#FDF1EE]/80 px-3 py-1 text-xs font-medium text-[#2D3B42] transition-colors hover:border-[#EF4623]/40 hover:bg-[#FDF1EE]"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <textarea
          id="symptom-textarea"
          rows={4}
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          placeholder="Example: Severe chest pain and sweating, or small burn on finger, or difficulty breathing..."
          className="mt-3 min-h-[125px] w-full flex-1 resize-none rounded-3xl border border-[#2D3B42]/15 bg-[#FDF1EE]/50 p-4 text-base leading-relaxed text-[#2D3B42] placeholder:text-[#2D3B42]/45 focus:border-[#EF4623] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#EF4623]/10 sm:text-[18px]"
        />

        {/* Optional Patient Context Modifiers */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#2D3B42]/55">
            Context:
          </span>
          {(["adult", "child", "elderly"] as const).map((age) => (
            <button
              key={age}
              type="button"
              onClick={() => onContextChange({ ...context, age_group: age })}
              className={`rounded-[30px] px-3 py-1 text-xs font-semibold capitalize transition-colors ${
                context.age_group === age
                  ? "bg-[#2D3B42] text-white"
                  : "border border-[#2D3B42]/15 bg-white text-[#2D3B42] hover:bg-[#FDF1EE]"
              }`}
            >
              {age}
            </button>
          ))}
          <button
            type="button"
            onClick={() =>
              onContextChange({ ...context, pregnant: !context.pregnant })
            }
            className={`rounded-[30px] px-3 py-1 text-xs font-semibold transition-colors ${
              context.pregnant
                ? "bg-[#EF4623] text-white"
                : "border border-[#2D3B42]/15 bg-white text-[#2D3B42] hover:bg-[#FDF1EE]"
            }`}
          >
            Pregnant
          </button>
          <button
            type="button"
            onClick={() => toggleCondition("heart_condition")}
            className={`rounded-[30px] px-3 py-1 text-xs font-semibold transition-colors ${
              context.conditions.includes("heart_condition")
                ? "bg-[#EF4623] text-white"
                : "border border-[#2D3B42]/15 bg-white text-[#2D3B42] hover:bg-[#FDF1EE]"
            }`}
          >
            Heart condition
          </button>
          <button
            type="button"
            onClick={() => toggleCondition("asthma")}
            className={`rounded-[30px] px-3 py-1 text-xs font-semibold transition-colors ${
              context.conditions.includes("asthma")
                ? "bg-[#EF4623] text-white"
                : "border border-[#2D3B42]/15 bg-white text-[#2D3B42] hover:bg-[#FDF1EE]"
            }`}
          >
            Asthma
          </button>
        </div>

        {voiceMessage && (
          <p className="mt-2.5 rounded-2xl bg-[#FDF1EE] px-4 py-2 text-xs font-medium text-[#2D3B42] sm:text-sm">
            {voiceMessage}
          </p>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          {!isRecording ? (
            <button
              type="button"
              onClick={startVoiceInput}
              disabled={isTranscribing || isAssessing}
              className="inline-flex items-center justify-center gap-2 rounded-[30px] border border-[#2D3B42]/15 bg-[#FDF1EE] px-5 py-3 text-sm font-semibold text-[#2D3B42] shadow-lg shadow-[#EF4623]/20 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:bg-[#fae2dc] disabled:opacity-50"
            >
              {isTranscribing ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#EF4623]" aria-hidden="true" />
              ) : (
                <Mic className="h-4 w-4 text-[#EF4623]" aria-hidden="true" />
              )}
              <span>{isTranscribing ? "Transcribing..." : "Voice Input"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopVoiceInput}
              className="inline-flex items-center justify-center gap-2 rounded-[30px] bg-[#EF4623] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[#EF4623]/20 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#d83a19]"
            >
              <Square className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Stop Recording</span>
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={!text.trim() || isAssessing}
          className="inline-flex items-center justify-center gap-2.5 rounded-[30px] bg-[#2D3B42] px-7 py-3.5 text-base font-bold text-white shadow-lg shadow-[#EF4623]/20 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:bg-[#1f292e] disabled:cursor-not-allowed disabled:bg-[#2D3B42]/30 disabled:shadow-none"
        >
          {isAssessing ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="h-4 w-4 text-[#EF4623]" aria-hidden="true" />
          )}
          <span>{isAssessing ? "Analysing..." : "Analyse Symptoms"}</span>
        </button>
      </div>
    </form>
  );
}
