"""Application settings, driven by environment variables and an optional .env file."""
from functools import lru_cache
from pathlib import Path
from typing import Literal, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    APP_ENV: str = "development"
    APP_NAME: str = "ArchLens"
    APP_VERSION: str = "0.2.0"
    LOG_SENSITIVE_CONTENT: bool = False

    ARCHLENS_DATA_DIR: Path = Path("./data")
    MAX_UPLOAD_BYTES: int = 20 * 1024 * 1024

    OLLAMA_BASE_URL: str = "http://127.0.0.1:11434"
    OLLAMA_MODEL: str = "gemma4:e4b"
    OLLAMA_EMBED_MODEL: str = "embeddinggemma"
    OLLAMA_TIMEOUT_SECONDS: int = 600
    OLLAMA_NUM_CTX: int = 16384
    OLLAMA_NUM_PREDICT: int = 4096
    OLLAMA_THINK: bool = False

    EMBED_QUERY_PREFIX: str = "task: search result | query: "
    EMBED_DOCUMENT_PREFIX: str = "title: none | text: "

    CHUNK_TARGET_CHARS: int = 1500
    EXTRACTION_BATCH_CHARS: int = 5000
    RRF_K: int = 60
    RRF_DENSE_WEIGHT: float = 2.0
    RETRIEVAL_TOP_K: int = 10

    ANN_ENABLED: bool = True
    ANN_MIN_VECTORS: int = 500
    ANN_M: int = 16
    ANN_EF_CONSTRUCTION: int = 200
    ANN_EF_SEARCH: int = 64

    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_DEFAULT: str = "60/minute"
    RATE_LIMIT_LLM: str = "10/minute"

    ALLOWED_ORIGINS: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    NOTION_API_KEY: Optional[str] = None
    NOTION_PARENT_PAGE_ID: Optional[str] = None

    GITHUB_READ_TOKEN: Optional[str] = None

    LLM_PROVIDER: Literal["ollama", "openai", "gemini", "fixture"] = "ollama"
    OPENAI_API_KEY: Optional[str] = None
    OPENAI_BASE_URL: str = "https://api.openai.com/v1"
    OPENAI_MODEL: str = "gpt-4o-mini"
    OPENAI_EMBED_MODEL: Optional[str] = None
    OPENAI_TIMEOUT_SECONDS: int = 120
    GEMINI_API_KEY: Optional[str] = None
    GEMINI_BASE_URL: str = "https://generativelanguage.googleapis.com/v1beta/openai"
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    GEMINI_EMBED_MODEL: Optional[str] = "gemini-embedding-001"

    FORGE_ENABLED: bool = False
    FORGE_APP_ID: Optional[str] = None
    FORGE_AUTH_MODE: Literal["atlassian", "local"] = "atlassian"
    FORGE_JWKS_URL: str = "https://forge.cdn.prod.atlassian-dev.net/.well-known/jwks.json"
    FORGE_LOCAL_JWKS_FILE: Optional[Path] = None
    EXPOSE_LEGACY_API: bool = True

    @property
    def hosted_api_key(self) -> Optional[str]:
        return self.GEMINI_API_KEY if self.LLM_PROVIDER == "gemini" else self.OPENAI_API_KEY

    @property
    def hosted_base_url(self) -> str:
        return self.GEMINI_BASE_URL if self.LLM_PROVIDER == "gemini" else self.OPENAI_BASE_URL

    @property
    def hosted_model(self) -> str:
        return self.GEMINI_MODEL if self.LLM_PROVIDER == "gemini" else self.OPENAI_MODEL

    @property
    def hosted_embed_model(self) -> Optional[str]:
        return self.GEMINI_EMBED_MODEL if self.LLM_PROVIDER == "gemini" else self.OPENAI_EMBED_MODEL

    @property
    def is_production(self) -> bool:
        return self.APP_ENV == "production"

    def assert_safe_for_environment(self) -> None:
        if not self.is_production:
            return
        problems = []
        if self.LLM_PROVIDER == "fixture":
            problems.append("LLM_PROVIDER=fixture is a local test provider")
        if self.FORGE_AUTH_MODE == "local" or self.FORGE_LOCAL_JWKS_FILE:
            problems.append("local Forge token verification is not allowed")
        if self.FORGE_ENABLED and not self.FORGE_APP_ID:
            problems.append("FORGE_APP_ID is required")
        if self.FORGE_ENABLED and self.EXPOSE_LEGACY_API:
            problems.append("EXPOSE_LEGACY_API must be false when the Forge API is public")
        if self.LLM_PROVIDER == "openai" and not self.OPENAI_API_KEY:
            problems.append("OPENAI_API_KEY is required for LLM_PROVIDER=openai")
        if self.LLM_PROVIDER == "gemini" and not self.GEMINI_API_KEY:
            problems.append("GEMINI_API_KEY is required for LLM_PROVIDER=gemini")
        if problems:
            raise RuntimeError("Unsafe production configuration: " + "; ".join(problems))

    @property
    def is_development(self) -> bool:
        return self.APP_ENV == "development"

    @property
    def data_dir(self) -> Path:
        return self.ARCHLENS_DATA_DIR.resolve()

    @property
    def uploads_dir(self) -> Path:
        return self.data_dir / "uploads"

    @property
    def database_url(self) -> str:
        return f"sqlite+aiosqlite:///{(self.data_dir / 'archlens.db').as_posix()}"


@lru_cache
def get_settings() -> Settings:
    return Settings()
