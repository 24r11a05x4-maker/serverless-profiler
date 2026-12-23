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

    # Optional AWS integration settings (used when PROVIDER_MODE=aws)
    aws_region: str = "ap-south-1"
    aws_lambda_function_name: str = ""
    aws_sqs_queue_url: str = ""
    aws_dynamodb_experiments_table: str = ""
    aws_dynamodb_users_table: str = ""
    aws_sns_alert_topic_arn: str = ""
    aws_cloudwatch_namespace: str = "ServerlessPulse"
    aws_cloudwatch_log_group: str = ""
    aws_fallback_to_local: bool = True

    # Optional Amazon Product Advertising API (PA-API 5.0) settings for amazon.in
    amazon_paapi_access_key: str = ""
    amazon_paapi_secret_key: str = ""
    amazon_paapi_partner_tag: str = ""
    amazon_paapi_host: str = "webservices.amazon.in"
    amazon_paapi_region: str = "eu-west-1"
    amazon_paapi_marketplace: str = "www.amazon.in"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache()
def get_env_settings() -> Settings:
    return Settings()
