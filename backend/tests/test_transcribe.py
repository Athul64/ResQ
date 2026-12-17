"""Tests for /transcribe speech-to-text endpoint and fallback behavior."""

from unittest.mock import AsyncMock, MagicMock, patch

from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_transcribe_missing_key_returns_clear_fallback(monkeypatch) -> None:
    monkeypatch.setenv("SPEECH_TO_TEXT_PROVIDER", "mock")
    monkeypatch.setenv("SPEECH_TO_TEXT_API_KEY", "")
    from config import get_settings

    get_settings.cache_clear()
    try:
        response = client.post(
            "/transcribe",
            files={"file": ("voice.webm", b"dummy-audio-bytes", "audio/webm")},
        )
        assert response.status_code == 200
        payload = response.json()
        assert payload["text"] == ""
        assert payload["available"] is False
        assert "unavailable" in payload["message"].lower()
    finally:
        get_settings.cache_clear()


def test_transcribe_local_whisper_provider(monkeypatch) -> None:
    monkeypatch.setenv("SPEECH_TO_TEXT_PROVIDER", "local")
    from config import get_settings

    get_settings.cache_clear()
    try:
        with patch("tools.speech._transcribe_local_sync", return_value="severe chest pain"):
            response = client.post(
                "/transcribe",
                files={"file": ("voice.webm", b"fake-audio-data", "audio/webm")},
            )
        assert response.status_code == 200
        payload = response.json()
        assert payload["available"] is True
        assert payload["provider"] == "local"
        assert payload["text"] == "severe chest pain"
    finally:
        get_settings.cache_clear()


def test_transcribe_empty_audio_returns_clear_message() -> None:
    response = client.post(
        "/transcribe",
        files={"file": ("empty.webm", b"", "audio/webm")},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["available"] is False
    assert "no audio" in payload["message"].lower()


def test_transcribe_with_configured_openai_provider(monkeypatch) -> None:
    monkeypatch.setenv("SPEECH_TO_TEXT_PROVIDER", "openai")
    monkeypatch.setenv("SPEECH_TO_TEXT_API_KEY", "test-key-123")
    from config import get_settings

    get_settings.cache_clear()
    try:
        mock_response = MagicMock()
        mock_response.json.return_value = {"text": "I have chest pain and dizziness"}
        mock_response.raise_for_status.return_value = None

        mock_client = AsyncMock()
        mock_client.__aenter__.return_value.post = AsyncMock(return_value=mock_response)

        with patch("tools.speech.httpx.AsyncClient", return_value=mock_client):
            response = client.post(
                "/transcribe",
                files={"file": ("speech.webm", b"fake-audio-data", "audio/webm")},
            )
        assert response.status_code == 200
        payload = response.json()
        assert payload["available"] is True
        assert payload["text"] == "I have chest pain and dizziness"
        assert payload["provider"] == "openai"
    finally:
        get_settings.cache_clear()


def test_transcribe_local_whisper_provider(monkeypatch) -> None:
    monkeypatch.setenv("SPEECH_TO_TEXT_PROVIDER", "local")
    from config import get_settings

    get_settings.cache_clear()
    try:
        with patch("tools.speech._transcribe_local_sync", return_value="severe chest pain"):
            response = client.post(
                "/transcribe",
                files={"file": ("voice.webm", b"fake-audio-data", "audio/webm")},
            )
        assert response.status_code == 200
        payload = response.json()
        assert payload["available"] is True
        assert payload["provider"] == "local"
        assert payload["text"] == "severe chest pain"
    finally:
        get_settings.cache_clear()
