"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  BookOpen,
  Clock,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { FirstAidData } from "@/lib/assess";

interface FirstAidStepsProps {
  firstAid: FirstAidData | null;
  loading: boolean;
}

function formatClock(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function FirstAidSteps({ firstAid, loading }: FirstAidStepsProps) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [beatPulse, setBeatPulse] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState<number | null>(null);
  const [timerRunning, setTimerRunning] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  // 110 BPM CPR Metronome (~545ms interval)
  useEffect(() => {
    if (!metronomeOn) {
      setBeatPulse(false);
      return;
    }

    const triggerBeat = () => {
      setBeatPulse((p) => !p);
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
          const ctx = audioCtxRef.current;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = 660;
          gain.gain.value = 0.08;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.05);
        }
      } catch {
        // Visual pulse still runs even if Web Audio is blocked
      }
    };

    triggerBeat();
    const id = setInterval(triggerBeat, 545);
    return () => clearInterval(id);
  }, [metronomeOn]);

  // First-Aid Countdown Timer
  useEffect(() => {
    if (!timerRunning || timerSeconds === null) return;
    if (timerSeconds <= 0) {
      setTimerRunning(false);
      return;
    }
    const id = setTimeout(() => {
      setTimerSeconds((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearTimeout(id);
  }, [timerRunning, timerSeconds]);

  if (loading && !firstAid) {
    return (
      <section className="animate-fade-up rounded-[2rem] border border-[#2D3B42]/10 bg-white p-6 shadow-sm sm:p-7">
        <div className="flex items-center gap-2.5 text-[#EF4623]">
          <BookOpen className="h-5 w-5 animate-pulse" aria-hidden="true" />
          <h2 className="font-serif text-3xl tracking-tight text-[#2D3B42]">
            First-Aid Guidance
          </h2>
        </div>
        <p className="mt-3 text-base text-[#2D3B42]/70">
          Retrieving evidence-grounded first-aid instructions from knowledge base...
        </p>
      </section>
    );
  }

  if (!firstAid) return null;

  const hasSteps = firstAid.steps && firstAid.steps.length > 0;
  const combinedText = `${firstAid.steps.join(" ")} ${firstAid.sources
    .map((s) => s.document)
    .join(" ")}`.toLowerCase();

  const showCprMetronome =
    combinedText.includes("cpr") || combinedText.includes("compressions");
  const showBurnTimer = combinedText.includes("burn");
  const showBleedingTimer = combinedText.includes("bleeding");

  const toggleSpeak = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const speechText = firstAid.steps
      .map((s, idx) => `Step ${idx + 1}. ${s}`)
      .join(" ");
    const utterance = new SpeechSynthesisUtterance(speechText);
    utterance.rate = 0.95;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setIsSpeaking(true);
  };

  const startPresetTimer = (minutes: number) => {
    setTimerSeconds(minutes * 60);
    setTimerRunning(true);
  };

  return (
    <section className="animate-fade-up rounded-[2rem] border border-[#2D3B42]/10 bg-white p-6 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2D3B42]/10 pb-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-[#EF4623]" aria-hidden="true" />
          <h2 className="font-serif text-3xl tracking-tight text-[#2D3B42]">
            Safe <span className="italic text-[#EF4623]">First-Aid</span> Remedies
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasSteps && (
            <button
              type="button"
              onClick={toggleSpeak}
              className={`inline-flex items-center gap-1.5 rounded-[30px] px-4 py-1.5 text-xs font-bold shadow-lg shadow-[#EF4623]/20 transition-all ${
                isSpeaking
                  ? "bg-[#EF4623] text-white"
                  : "border border-[#2D3B42]/15 bg-[#FDF1EE] text-[#2D3B42] hover:bg-[#fae2dc]"
              }`}
            >
              {isSpeaking ? (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-[#EF4623]" aria-hidden="true" />
              )}
              <span>{isSpeaking ? "Stop Voice" : "Read Aloud"}</span>
            </button>
          )}
          <span className="rounded-[30px] bg-[#FDF1EE] px-3.5 py-1 text-xs font-semibold text-[#2D3B42]">
            DRAFT – REQUIRES CLINICAL REVIEW
          </span>
        </div>
      </div>

      {/* Interactive Emergency Action Tools (CPR Metronome / Cool Burn / Direct Pressure Timer) */}
      {(showCprMetronome || showBurnTimer || showBleedingTimer) && (
        <div className="mt-4 flex flex-wrap items-center gap-2.5 rounded-3xl border border-[#EF4623]/20 bg-[#FDF1EE]/80 p-3.5">
          {showCprMetronome && (
            <button
              type="button"
              onClick={() => setMetronomeOn((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-[30px] px-4 py-2 text-xs font-bold shadow-sm transition-all ${
                metronomeOn
                  ? "bg-[#EF4623] text-white"
                  : "bg-white text-[#2D3B42] border border-[#2D3B42]/15"
              }`}
            >
              <Activity
                className={`h-4 w-4 transition-transform ${
                  beatPulse ? "scale-125" : "scale-100"
                }`}
                aria-hidden="true"
              />
              <span>
                {metronomeOn ? "Stop 110 BPM CPR Beat" : "Start 110 BPM CPR Metronome"}
              </span>
            </button>
          )}

          {showBurnTimer && (
            <button
              type="button"
              onClick={() => startPresetTimer(20)}
              className="inline-flex items-center gap-1.5 rounded-[30px] border border-[#2D3B42]/15 bg-white px-4 py-2 text-xs font-bold text-[#2D3B42] hover:bg-[#FDF1EE]"
            >
              <Clock className="h-3.5 w-3.5 text-[#EF4623]" aria-hidden="true" />
              <span>Start 20-Min Burn Cooling Timer</span>
            </button>
          )}

          {showBleedingTimer && (
            <button
              type="button"
              onClick={() => startPresetTimer(10)}
              className="inline-flex items-center gap-1.5 rounded-[30px] border border-[#2D3B42]/15 bg-white px-4 py-2 text-xs font-bold text-[#2D3B42] hover:bg-[#FDF1EE]"
            >
              <Clock className="h-3.5 w-3.5 text-[#EF4623]" aria-hidden="true" />
              <span>Start 10-Min Direct Pressure Timer</span>
            </button>
          )}

          {timerSeconds !== null && (
            <div className="ml-auto flex items-center gap-2 rounded-[30px] bg-[#2D3B42] px-4 py-1.5 text-xs font-bold text-white">
              <span>{formatClock(timerSeconds)}</span>
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className="text-[#EF4623] underline"
              >
                {timerRunning ? "Pause" : "Resume"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setTimerSeconds(null);
                }}
                className="text-white/75 underline"
              >
                Reset
              </button>
            </div>
          )}
        </div>
      )}

      {hasSteps ? (
        <ol className="mt-5 space-y-3">
          {firstAid.steps.map((step, index) => (
            <li
              key={`${index}-${step.slice(0, 24)}`}
              className="flex items-start gap-3.5 rounded-3xl bg-[#FDF1EE]/75 p-4 text-[17px] leading-relaxed text-[#2D3B42]"
            >
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EF4623] text-xs font-bold text-white shadow-sm shadow-[#EF4623]/20">
                {index + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      ) : (
        <div className="mt-5 flex items-start gap-3 rounded-3xl border border-amber-200 bg-[#FDF1EE] p-4 text-base text-[#2D3B42]">
          <AlertCircle className="mt-1 h-5 w-5 shrink-0 text-[#EF4623]" aria-hidden="true" />
          <p>
            {firstAid.unavailable_reason ||
              "Reliable first-aid guidance for these specific symptoms is unavailable in the local knowledge base. Seek professional medical assistance or call 112."}
          </p>
        </div>
      )}

      {firstAid.warnings && firstAid.warnings.length > 0 && (
        <div className="mt-5 rounded-3xl border border-red-200 bg-[#FDF1EE] p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-red-800">
            What to Avoid
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-base text-[#2D3B42]">
            {firstAid.warnings.map((warning, idx) => (
              <li key={`${idx}-${warning.slice(0, 20)}`}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {firstAid.sources && firstAid.sources.length > 0 && (
        <div className="mt-5 border-t border-[#2D3B42]/10 pt-4">
          <p className="text-xs font-bold uppercase tracking-wider text-[#2D3B42]/60">
            Retrieved Knowledge Sources
          </p>
          <ul className="mt-2 space-y-1.5">
            {firstAid.sources.map((src, idx) => (
              <li
                key={`${src.document}-${idx}`}
                className="text-sm text-[#2D3B42]/80"
              >
                <span className="font-semibold text-[#2D3B42]">{src.title}</span>{" "}
                — <code className="rounded-lg bg-[#FDF1EE] px-2 py-0.5 text-xs">{src.document}</code>
                {src.section ? ` (${src.section})` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
