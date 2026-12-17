"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, Mic, Search, Square } from "lucide-react";
import { transcribeAudioBlob } from "@/lib/assess";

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

interface SymptomInputProps {
  text: string;
  onTextChange: (next: string) => void;
  onSubmit: () => void;
  isAssessing: boolean;
  locationState: {
    lat: number | null;
    lng: number | null;
    status: "idle" | "locating" | "granted" | "denied" | "unsupported";
  };
  onRequestLocation: () => void;
}

export function SymptomInput({
  text,
  onTextChange,
  onSubmit,
  isAssessing,
  locationState,
  onRequestLocation,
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

    // Start browser Web Speech API as live fallback alongside MediaRecorder when supported
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = false;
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
      setVoiceMessage("Listening with browser speech recognition... Click Stop when finished.");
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

  return (
    <form
      onSubmit={handleFormSubmit}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor="symptom-textarea"
          className="text-base font-bold text-slate-900"
        >
          Describe Symptoms (Text or Voice)
        </label>

        <button
          type="button"
          onClick={onRequestLocation}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
          {locationState.status === "granted" && "Location active"}
          {locationState.status === "locating" && "Locating..."}
          {locationState.status === "denied" && "Location denied (tap to retry)"}
          {locationState.status === "unsupported" && "Location unsupported"}
          {locationState.status === "idle" && "Share location for hospitals"}
        </button>
      </div>

      <textarea
        id="symptom-textarea"
        rows={4}
        value={text}
        onChange={(e) => onTextChange(e.target.value)}
        placeholder="Example: Severe chest pain and sweating, or small burn on finger, or difficulty breathing..."
        className="mt-3 w-full rounded-xl border border-slate-300 bg-white p-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
      />

      {voiceMessage && (
        <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-900">
          {voiceMessage}
        </p>
      )}

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          {!isRecording ? (
            <button
              type="button"
              onClick={startVoiceInput}
              disabled={isTranscribing || isAssessing}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
            >
              {isTranscribing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Mic className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isTranscribing ? "Transcribing..." : "Voice Input"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopVoiceInput}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
            >
              <Square className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Stop Recording</span>
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={!text.trim() || isAssessing}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {isAssessing ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{isAssessing ? "Analysing..." : "Analyse Symptoms"}</span>
        </button>
      </div>
    </form>
  );
}
