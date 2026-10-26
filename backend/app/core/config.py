"""Module quản lý cấu hình tập trung cho toàn ứng dụng."""

from pathlib import Path
from typing import List

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Driver PostgreSQL duy nhất của dự án (psycopg 3). Ghi rõ trong chuỗi kết nối để
# không phụ thuộc vào driver mặc định của từng phiên bản SQLAlchemy.
_DRIVER = "postgresql+psycopg://"
_JWT_SECRET_MAU = "thay_bang_chuoi_ngau_nhien_dai_it_nhat_32_ky_tu"
_JWT_ALGORITHMS = {"HS256", "HS384", "HS512"}
_MAILER_BACKENDS = {"console", "smtp"}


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

    # Cấu hình JWT & Phiên đăng nhập
    JWT_SECRET: str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    @field_validator("JWT_SECRET")
    @classmethod
    def _khoa_du_manh(cls, v: str) -> str:
        """Khóa ký token phải dài và KHÔNG phải chuỗi mẫu chép từ .env.example."""
        if v == _JWT_SECRET_MAU:
            raise ValueError("JWT_SECRET đang là chuỗi mẫu trong .env.example — thay bằng chuỗi ngẫu nhiên dài.")
        if len(v) < 32:
            raise ValueError("JWT_SECRET phải dài ít nhất 32 ký tự.")
        return v

    @field_validator("JWT_ALGORITHM")
    @classmethod
    def _thuat_toan_cho_phep(cls, v: str) -> str:
        """Chỉ nhận thuật toán HMAC. Chặn các giá trị nguy hiểm như "none" (token không chữ ký)."""
        if v not in _JWT_ALGORITHMS:
            raise ValueError(f"JWT_ALGORITHM chỉ nhận {', '.join(sorted(_JWT_ALGORITHMS))}.")
        return v

    # Cấu hình Xác thực Email
    INTERNAL_EMAIL_DOMAIN: str = "dau.edu.vn"
    VERIFY_CODE_LENGTH: int = 6
    VERIFY_CODE_EXPIRE_MINUTES: int = 15
    VERIFY_CODE_RESEND_COOLDOWN_SECONDS: int = 60
    VERIFY_CODE_MAX_ATTEMPTS: int = 5
    CHECKIN_OPEN_BEFORE_MINUTES: int = 30

    # Cách gửi thư: "console" ghi mã vào log khi phát triển; "smtp" gửi thư thật (Gmail: mật khẩu ứng dụng).
    MAILER_BACKEND: str = "console"
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    # Địa chỉ người gửi hiện trong thư; để trống thì dùng SMTP_USER.
    MAIL_FROM: str = ""
    SMTP_TIMEOUT_SECONDS: int = 15

    # Đăng ký khách qua link / QR (docs/05 v0.2): giới hạn số lượt đăng ký khách từ MỘT địa chỉ IP trong một
    # khoảng thời gian — biểu mẫu công khai, không mã email, nên chặn việc dùng nó để tạo tài khoản rác hàng loạt.
    # Đặt rộng tay vì cả lớp dùng chung Wi-Fi trường có thể ra cùng một IP.
    GUEST_REGISTRATION_IP_LIMIT: int = 30
    GUEST_REGISTRATION_IP_WINDOW_MINUTES: int = 10

    # Cấu hình AI Khuôn mặt (YuNet + SFace - Chức năng 10 & 11)
    FACE_MODEL_DIR: str = ""
    FACE_DETECT_SCORE: float = 0.9
    FACE_MIN_SIZE_PX: int = 80
    FACE_BLUR_MIN_VARIANCE: float = 60.0
    FACE_MATCH_THRESHOLD: float = 0.363
    FACE_CONSENT_VERSION: str = "2026-10-v1"
    FACE_RETENTION_MONTHS: int = 12
    UPLOAD_MAX_MB: int = 5
    IMAGE_MAX_EDGE_PX: int = 640

    @field_validator("FACE_RETENTION_MONTHS")
    @classmethod
    def _kiem_thoi_gian_luu_tru(cls, v: int) -> int:
        if v < 1:
            raise ValueError("FACE_RETENTION_MONTHS phải lớn hơn hoặc bằng 1.")
        return v

    # Cấu hình Liveness & Thử thách chống giả mạo (MediaPipe Face Landmarker - Chức năng 11 & 12)
    LIVENESS_MODEL_FILENAME: str = "face_landmarker.task"
    LIVENESS_BLINK_SCORE: float = 0.5
    # Tư thế ban đầu bắt buộc ở pha 1 (mở mắt, nhìn thẳng): động tác ở pha 2 phải là THAY ĐỔI thật,
    # nên một tấm ảnh in đang nhắm mắt / đang quay đầu không qua được.
    LIVENESS_OPEN_EYE_MAX: float = 0.3
    LIVENESS_FRONTAL_MAX_DEG: float = 10.0
    LIVENESS_YAW_DEG: float = 20.0
    CHALLENGE_TTL_SECONDS: int = 5
    LIVENESS_TOKEN_TTL_SECONDS: int = 180

    # Vùng giữa khung hình khi check-in (khớp CENTER_ZONE frontend - Chức năng 12)
    CENTER_ZONE_WIDTH_RATIO: float = 0.5
    CENTER_ZONE_HEIGHT_RATIO: float = 0.7

    # Khoảng cách tối thiểu giữa ứng viên giống nhất và ứng viên giống nhì (Chức năng 12)
    FACE_MATCH_MARGIN: float = 0.05

    # Thư mục lưu file log đo số liệu thực địa (CSV). Mặc định rỗng là tắt ghi đo (Giai đoạn 2.2).
    MEASURE_LOG_DIR: str = ""

    @field_validator("FACE_MODEL_DIR", mode="before")
    @classmethod
    def _chuan_hoa_model_dir(cls, v: str | None) -> str:
        if not v:
            return str(Path(__file__).resolve().parents[2] / "ai_models")
        return v

    @model_validator(mode="after")
    def _khong_ghi_ma_ra_log_khi_chay_that(self) -> "Settings":
        """Production mà vẫn dùng mailer ghi log -> mã xác nhận của người dùng thật nằm trong log. Chặn ngay."""
        if self.MAILER_BACKEND not in _MAILER_BACKENDS:
            raise ValueError(f"MAILER_BACKEND chỉ nhận {', '.join(sorted(_MAILER_BACKENDS))}.")
        if self.MAILER_BACKEND == "smtp" and not (self.SMTP_USER and self.SMTP_PASSWORD):
            raise ValueError("MAILER_BACKEND=smtp cần SMTP_USER và SMTP_PASSWORD (Gmail: mật khẩu ứng dụng) trong .env.")
        if self.ENVIRONMENT == "production" and self.MAILER_BACKEND == "console":
            raise ValueError(
                "ENVIRONMENT=production không được dùng MAILER_BACKEND=console (mã xác nhận sẽ nằm trong log). "
                "Cấu hình mailer gửi thư thật trước khi chạy production."
            )
        return self


# Khởi tạo một singleton instance để dùng xuyên suốt dự án.
# Thiếu DATABASE_URL / DATABASE_URL_TEST thì báo lỗi rõ ràng ngay lúc khởi động.
settings = Settings()  # type: ignore[call-arg]
