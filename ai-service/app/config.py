from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    ai_service_api_key: str = "pawconnect_local_internal_ai_token"
    max_image_bytes: int = 5 * 1024 * 1024
    blur_threshold: float = 60.0
    min_brightness: float = 40.0
    max_brightness: float = 240.0
    min_dimension: int = 80
    embedding_model: str = "dinov2-small"
    embedding_version: str = "v1"

    model_config = SettingsConfigDict(
        env_file=str(ROOT_ENV),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
