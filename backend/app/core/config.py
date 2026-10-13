"""Module quản lý cấu hình tập trung cho toàn ứng dụng."""

from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Driver PostgreSQL duy nhất của dự án (psycopg 3). Ghi rõ trong chuỗi kết nối để
# không phụ thuộc vào driver mặc định của từng phiên bản SQLAlchemy.
_DRIVER = "postgresql+psycopg://"


class Settings(BaseSettings):
    """Lớp cấu hình ứng dụng, tự động đọc từ biến môi trường hoặc file .env."""

    ENVIRONMENT: str = "development"
    # Mặc định chỉ nghe trên máy này. Frontend gọi qua proxy của Vite nên không cần mở ra mạng.
    HOST: str = "127.0.0.1"
    PORT: int = 8000
    API_PREFIX: str = "/api"
    LOG_LEVEL: str = "INFO"

    # BẮT BUỘC đọc từ .env — không có giá trị mặc định chứa tài khoản / mật khẩu trong mã.
    DATABASE_URL: str
    DATABASE_URL_TEST: str

    # CORS origins (khi phát triển frontend đi qua proxy nên thực tế không cần CORS)
    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    @field_validator("DATABASE_URL", "DATABASE_URL_TEST")
    @classmethod
    def _chuan_hoa_driver(cls, url: str) -> str:
        """Chấp nhận cả `postgresql://` lẫn `postgresql+psycopg://`, luôn trả về dạng ghi rõ driver."""
        if url.startswith("postgresql://"):
            return _DRIVER + url[len("postgresql://"):]
        if url.startswith("postgres://"):
            return _DRIVER + url[len("postgres://"):]
        if not url.startswith(_DRIVER):
            raise ValueError("Chuỗi kết nối phải dùng PostgreSQL với driver psycopg (postgresql+psycopg://...).")
        return url

    # Đọc cấu hình từ file .env trong thư mục chạy lệnh (thư mục backend/)
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )


# Khởi tạo một singleton instance để dùng xuyên suốt dự án.
# Thiếu DATABASE_URL / DATABASE_URL_TEST thì báo lỗi rõ ràng ngay lúc khởi động.
settings = Settings()  # type: ignore[call-arg]
