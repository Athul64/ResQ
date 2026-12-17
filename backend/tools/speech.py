"""Configurable speech-to-text transcription helper with local Whisper & safe fallback."""

from __future__ import annotations

import asyncio
from functools import lru_cache
import os
from pathlib import Path
import tempfile
from typing import Any, Dict

import httpx

from config import BACKEND_DIR, get_settings


@lru_cache(maxsize=1)
def _get_local_whisper_model():
    """Lazily load and cache the local faster-whisper model."""
    os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
    cache_dir = BACKEND_DIR / ".whisper_cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    from faster_whisper import WhisperModel

    return WhisperModel(
        "tiny.en",
        device="cpu",
        compute_type="int8",
        download_root=str(cache_dir),
    )


def _transcribe_local_sync(audio_bytes: bytes, suffix: str = ".webm") -> str:
    """Decode audio bytes locally using faster-whisper and return transcript text."""
    model = _get_local_whisper_model()
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(audio_bytes)
        tmp_path = Path(tmp.name)

    try:
        segments, _info = model.transcribe(
            str(tmp_path),
            beam_size=1,
            vad_filter=True,
        )
        text = " ".join(seg.text.strip() for seg in segments if seg.text.strip()).strip()
        return text
    finally:
        try:
            tmp_path.unlink(missing_ok=True)
        except OSError:
            pass


async def transcribe_audio_bytes(
    audio_bytes: bytes,
    filename: str = "recording.webm",
    content_type: str = "audio/webm",
) -> Dict[str, Any]:
    """Transcribe uploaded audio using local Whisper, OpenAI/Groq, or safe fallback."""
    if not audio_bytes:
        return {
            "text": "",
            "available": False,
            "provider": "none",
            "message": "No audio data was received. Please try recording again or type your symptoms.",
        }

    settings = get_settings()
    provider = settings.speech_to_text_provider.strip().lower()
    api_key = settings.speech_to_text_api_key.strip()

    if provider == "local":
        suffix = Path(filename or "recording.webm").suffix or ".webm"
        try:
            text = await asyncio.to_thread(_transcribe_local_sync, audio_bytes, suffix)
            return {
                "text": text,
                "available": True,
                "provider": "local",
                "message": "" if text else "No speech was recognized in the recording.",
            }
        except Exception:
            return {
                "text": "",
                "available": False,
                "provider": "local",
                "message": (
                    "Local speech-to-text could not process this audio recording. "
                    "Please type your symptoms directly."
                ),
            }

    if provider in {"", "none", "mock"} or not api_key:
        return {
            "text": "",
            "available": False,
            "provider": provider or "mock",
            "message": (
                "Server speech-to-text is unavailable without a configured transcription API key. "
                "Please use browser voice input or type your symptoms directly."
            ),
        }

    if provider == "gemini":
        try:
            def _gemini_transcribe() -> str:
                from google import genai
                from google.genai import types

                client = genai.Client(api_key=api_key)
                resp = client.models.generate_content(
                    model="gemini-2.5-flash",
                    contents=[
                        "Transcribe the spoken words in this audio accurately. Return ONLY the verbatim transcript text and nothing else.",
                        types.Part.from_bytes(
                            data=audio_bytes,
                            mime_type=content_type or "audio/webm",
                        ),
                    ],
                )
                return str(resp.text or "").strip()

            text = await asyncio.to_thread(_gemini_transcribe)
            return {
                "text": text,
                "available": True,
                "provider": "gemini",
                "message": "" if text else "No speech was recognized in the recording.",
            }
        except Exception:
            try:
                suffix = Path(filename or "recording.webm").suffix or ".webm"
                text = await asyncio.to_thread(_transcribe_local_sync, audio_bytes, suffix)
                return {
                    "text": text,
                    "available": True,
                    "provider": "local-fallback",
                    "message": "" if text else "No speech was recognized in the recording.",
                }
            except Exception as local_exc:
                return {
                    "text": "",
                    "available": False,
                    "provider": "gemini",
                    "message": (
                        f"Speech-to-text fallback could not process the recording ({type(local_exc).__name__}). "
                        "Please type your symptoms directly."
                    ),
                }

    endpoint_map = {
        "openai": ("https://api.openai.com/v1/audio/transcriptions", "whisper-1"),
        "groq": ("https://api.groq.com/openai/v1/audio/transcriptions", "whisper-large-v3-turbo"),
    }

    if provider not in endpoint_map:
        return {
            "text": "",
            "available": False,
            "provider": provider,
            "message": (
                f"Unsupported speech-to-text provider '{provider}'. "
                "Please type your symptoms directly."
            ),
        }

    url, model = endpoint_map[provider]
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(
                url,
                headers={"Authorization": f"Bearer {api_key}"},
                files={"file": (filename or "audio.webm", audio_bytes, content_type or "audio/webm")},
                data={"model": model},
            )
            response.raise_for_status()
            payload = response.json()
            text = str(payload.get("text") or "").strip()
            return {
                "text": text,
                "available": True,
                "provider": provider,
                "message": "" if text else "No speech was recognized in the recording.",
            }
    except Exception:
        try:
            suffix = Path(filename or "recording.webm").suffix or ".webm"
            text = await asyncio.to_thread(_transcribe_local_sync, audio_bytes, suffix)
            return {
                "text": text,
                "available": True,
                "provider": "local-fallback",
                "message": "" if text else "No speech was recognized in the recording.",
            }
        except Exception:
            return {
                "text": "",
                "available": False,
                "provider": provider,
                "message": (
                    "Speech-to-text service could not be reached. "
                    "Please type your symptoms directly or call 112 if this is an emergency."
                ),
            }
