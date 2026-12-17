"""Application configuration loaded from environment variables."""

from functools import lru_cache
import os
from pathlib import Path
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent


def ensure_writable_crewai_env() -> None:
    """Configure writable CrewAI storage paths when OS user dirs are restricted."""
    os.environ.setdefault("OTEL_SDK_DISABLED", "true")
    os.environ.setdefault("CREWAI_DISABLE_TELEMETRY", "true")
    os.environ.setdefault("CREWAI_TRACING_ENABLED", "false")
    current_local = os.environ.get("LOCALAPPDATA", "")
    needs_redirect = True
    if current_local:
        try:
            probe_dir = Path(current_local) / "crewai" / "credentials"
            probe_dir.mkdir(parents=True, exist_ok=True)
            probe_file = probe_dir / ".resq_probe"
            probe_file.write_text("ok", encoding="utf-8")
            probe_file.unlink(missing_ok=True)
            secret_file = probe_dir / "secret.key"
            if secret_file.exists():
                secret_file.read_bytes()
            needs_redirect = False
        except OSError:
            needs_redirect = True
    if needs_redirect:
        crewai_dir = BACKEND_DIR / ".crewai_data"
        crewai_dir.mkdir(parents=True, exist_ok=True)
        os.environ["LOCALAPPDATA"] = str(crewai_dir)
        os.environ["CREWAI_STORAGE_DIR"] = str(crewai_dir)


ensure_writable_crewai_env()


class Settings(BaseSettings):
    """Centralized configuration for the ResQ backend."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "ResQ – AI-Powered Medical Emergency Assistance System"
    app_version: str = "0.1.0"

    # LLM configuration
    llm_provider: str = Field(default="openai", alias="LLM_PROVIDER")
    llm_model: str = Field(default="gpt-4o-mini", alias="LLM_MODEL")
    llm_api_key: str = Field(default="", alias="LLM_API_KEY")
    mock_llm: bool = Field(default=True, alias="MOCK_LLM")

    # ChromaDB configuration
    chroma_db_path: str = Field(default="./chroma_db", alias="CHROMA_DB_PATH")

    # Overpass / OpenStreetMap configuration
    overpass_api_url: str = Field(
        default="https://overpass-api.de/api/interpreter",
        alias="OVERPASS_API_URL",
    )

    # Speech-to-text configuration
    speech_to_text_provider: str = Field(
        default="mock", alias="SPEECH_TO_TEXT_PROVIDER"
    )
    speech_to_text_api_key: str = Field(
        default="", alias="SPEECH_TO_TEXT_API_KEY"
    )

    # CORS origins
    cors_origins_raw: str = Field(
        default="http://localhost:3000,http://127.0.0.1:3000",
        alias="CORS_ORIGINS",
    )

    @property
    def cors_origins(self) -> List[str]:
        """Return parsed list of allowed CORS origins."""
        origins = [
            origin.strip()
            for origin in self.cors_origins_raw.split(",")
            if origin.strip()
        ]
        return origins or ["http://localhost:3000"]

    @property
    def resolved_chroma_path(self) -> Path:
        """Resolve ChromaDB storage path relative to the backend directory."""
        path = Path(self.chroma_db_path)
        if not path.is_absolute():
            path = (BACKEND_DIR / path).resolve()
        return path

    @property
    def use_mock_llm(self) -> bool:
        """Use mock LLM when explicitly requested or when no API key is configured."""
        return self.mock_llm or not bool(self.llm_api_key.strip())


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
