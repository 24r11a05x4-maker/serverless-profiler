"""Application configuration loaded from environment variables."""

from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for the backend service."""

    app_name: str = "Adaptive Serverless Concurrency & Workload Cost-Optimization Profiler"
    app_env: str = "development"
    database_url: str = "sqlite:///./serverless_profiler.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    provider_mode: str = "local"
    seed_on_startup: bool = True
    auth_secret: str = "smartcart-local-dev-secret-change-in-prod"
    telemetry_salt: str = "smartcart-privacy-salt-v1"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache()
def get_env_settings() -> Settings:
    return Settings()
