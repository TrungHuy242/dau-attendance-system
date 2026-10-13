"""Module quản lý cấu hình tập trung cho toàn ứng dụng."""

from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Lớp cấu hình ứng dụng, tự động đọc từ biến môi trường hoặc file .env."""

    ENVIRONMENT: str = "development"
    PORT: int = 8000
    API_PREFIX: str = "/api"

    # Database URLs
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/dau_attendance"
    DATABASE_URL_TEST: str = "postgresql://postgres:postgres@localhost:5432/dau_attendance_test"

    # CORS origins
    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    # Đọc cấu hình từ file .env trong thư mục hiện tại hoặc cha
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )


# Khởi tạo một singleton instance để dùng xuyên suốt dự án
settings = Settings()
