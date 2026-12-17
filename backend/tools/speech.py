"""Configurable speech-to-text transcription helper with safe fallback."""

from __future__ import annotations

from typing import Any, Dict

import httpx

from config import get_settings


async def transcribe_audio_bytes(
    audio_bytes: bytes,
    filename: str = "recording.webm",
    content_type: str = "audio/webm",
) -> Dict[str, Any]:
    """Transcribe uploaded audio using the configured provider or return a safe fallback."""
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
        return {
            "text": "",
            "available": False,
            "provider": provider,
            "message": (
                "Speech-to-text service could not be reached. "
                "Please type your symptoms directly or call 112 if this is an emergency."
            ),
        }
