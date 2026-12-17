"""Tests for the ResQ backend health endpoint."""

from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_health_returns_ok() -> None:
    """GET /health should return 200 and service metadata."""
    response = client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "resq-backend"
    assert "mock_llm" in payload
    assert "llm_provider" in payload
