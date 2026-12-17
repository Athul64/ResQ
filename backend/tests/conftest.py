"""Pytest configuration ensuring isolated offline test execution."""

import pytest

from config import get_settings


@pytest.fixture(autouse=True)
def _isolate_settings(monkeypatch: pytest.MonkeyPatch):
    """Force deterministic mock mode during automated tests regardless of local .env."""
    monkeypatch.setenv("MOCK_LLM", "true")
    monkeypatch.setenv("LLM_PROVIDER", "openai")
    monkeypatch.setenv("LLM_MODEL", "gpt-4o-mini")
    monkeypatch.setenv("LLM_API_KEY", "")
    monkeypatch.setenv("SPEECH_TO_TEXT_PROVIDER", "mock")
    monkeypatch.setenv("SPEECH_TO_TEXT_API_KEY", "")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()
