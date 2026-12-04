"""Module quản lý cấu hình tập trung cho toàn ứng dụng."""

from pathlib import Path
from typing import List, Literal, Optional

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Driver PostgreSQL duy nhất của dự án (psycopg 3). Ghi rõ trong chuỗi kết nối để
# không phụ thuộc vào driver mặc định của từng phiên bản SQLAlchemy.
_DRIVER = "postgresql+psycopg://"
_JWT_SECRET_MAU = "thay_bang_chuoi_ngau_nhien_dai_it_nhat_32_ky_tu"
_JWT_ALGORITHMS = {"HS256", "HS384", "HS512"}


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
    # B6 (01/11/2026): ứng dụng chạy bằng tài khoản chỉ có quyền thường (nhóm `dau_app_quyen`), migration chạy bằng
    # tài khoản chủ bảng. Bỏ trống thì migration dùng DATABASE_URL như trước (máy chưa chuyển vẫn chạy được).
    MIGRATION_DATABASE_URL: Optional[str] = None
    # Tài khoản đăng nhập của ứng dụng — lệnh `python -m app.commands.tao_tai_khoan_csdl` tạo / đặt lại mật khẩu.
    DB_APP_USER: str = "dau_app"
    DB_APP_PASSWORD: Optional[str] = None

    # CORS origins (khi phát triển frontend đi qua proxy nên thực tế không cần CORS)
    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    @field_validator("DATABASE_URL", "DATABASE_URL_TEST", "MIGRATION_DATABASE_URL")
    @classmethod
    def _chuan_hoa_driver(cls, url: Optional[str]) -> Optional[str]:
        """Chấp nhận cả `postgresql://` lẫn `postgresql+psycopg://`, luôn trả về dạng ghi rõ driver."""
        if url is None or url == "":
            return None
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
    # Đăng nhập sai liên tiếp ngần ấy lần thì khóa đăng nhập tạm (BR-49, docs/06).
    LOGIN_MAX_FAILURES: int = 5
    LOGIN_LOCK_MINUTES: int = 15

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
    CHECKIN_OPEN_BEFORE_MINUTES: int = 30
    # Ra / vào (docs/09 mục 2): ra trước ends_at quá số phút này thì gắn nhãn "Về sớm" (BR-64).
    EARLY_LEAVE_MINUTES: int = 15
    # Trạm Ra còn nhận check-out thêm chừng này phút sau ends_at, kể cả khi phiên đã tự đóng (chưa xác nhận):
    # người tham gia ra về đúng lúc kết thúc, không để cửa ra tắt ngay giây ends_at.
    CHECKOUT_GRACE_MINUTES: int = 30
    # Trạm camera ghép bằng QR (docs/09 BR-70): mã ghép hết hạn sau số phút này nếu chưa quét.
    STATION_PAIR_TTL_MINUTES: int = 10
    # Trạm có tín hiệu trong chừng này giây thì coi là "đang chạy" (đèn xanh trên laptop, BR-72).
    STATION_ONLINE_SECONDS: int = 30
    # Ghi last_seen_at tối đa một lần mỗi chừng này giây: trạm gửi 3 khung/giây, không ghi CSDL mỗi khung.
    STATION_SEEN_WRITE_SECONDS: int = 10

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
    # N12 (28/11/2026): camera CỬA (chế độ Thụ động / Tắt — người ĐI qua, không dừng) nhận mặt nhỏ hơn và hơi nhòe
    # hơn: ảnh 640 px, người cách camera ~1-2 m thì mặt chỉ còn ~50-70 px. Gửi khuôn mặt (MH-31) và chế độ Có động
    # tác vẫn dùng hai ngưỡng trên. Giá trị tạm, chốt bằng số liệu đo ở N7.
    FACE_MIN_SIZE_PX_CUA: int = 48
    FACE_BLUR_MIN_VARIANCE_CUA: float = 35.0
    FACE_MATCH_THRESHOLD: float = 0.363
    # Ngưỡng kiểm trùng hồ sơ (B8): so một người với toàn bộ hồ sơ trong trường, số phép so lớn hơn hẳn check-in
    # (chỉ so trong danh sách đăng ký của một sự kiện), nên tách khỏi FACE_MATCH_THRESHOLD. Mặc định giữ 0.363.
    FACE_DUPLICATE_THRESHOLD: float = 0.363
    # M7 (04/12/2026): mô hình trích đặc trưng. "SFACE" (mặc định, OpenCV Zoo, 99,50 % LFW) hoặc "MOBILEFACENET" (tự
    # train trên tập con CASIA-WebFace, 98,60 % LFW, tệp 4 MB). Hai mô hình cho vector KHÁC KHÔNG GIAN — hồ sơ ghi tên
    # mô hình đã tạo ra nó, chỉ so với hồ sơ cùng mô hình; đổi mô hình thì mọi người phải gửi lại khuôn mặt.
    FACE_RECOGNIZER: Literal["SFACE", "MOBILEFACENET"] = "SFACE"
    MOBILEFACENET_FILENAME: str = "mobilefacenet_dau.onnx"
    # Ngưỡng riêng của MobileFaceNet: ngưỡng tối ưu trên LFW 0,287 + cùng khoảng an toàn backend đang cộng cho SFace
    # (0,363 - 0,335 tối ưu LFW của SFace = 0,028). Giá trị tạm, chốt lại bằng `do_nguong_trung` trên dữ liệu thật.
    MOBILEFACENET_MATCH_THRESHOLD: float = 0.315
    MOBILEFACENET_DUPLICATE_THRESHOLD: float = 0.315
    FACE_CONSENT_VERSION: str = "2026-10-v1"
    FACE_RETENTION_MONTHS: int = 12
    INVITATION_RETENTION_MONTHS: int = 12
    UPLOAD_MAX_MB: int = 5
    IMAGE_MAX_EDGE_PX: int = 640

    @model_validator(mode="after")
    def _kiem_nguong_trung(self) -> "Settings":
        """Kiểm tra cấu hình: FACE_DUPLICATE_THRESHOLD nhỏ hơn FACE_MATCH_THRESHOLD thì không khởi động được."""
        if self.FACE_DUPLICATE_THRESHOLD < self.FACE_MATCH_THRESHOLD:
            raise ValueError(
                f"FACE_DUPLICATE_THRESHOLD ({self.FACE_DUPLICATE_THRESHOLD}) không được nhỏ hơn "
                f"FACE_MATCH_THRESHOLD ({self.FACE_MATCH_THRESHOLD})."
            )
        if self.MOBILEFACENET_DUPLICATE_THRESHOLD < self.MOBILEFACENET_MATCH_THRESHOLD:
            raise ValueError(
                f"MOBILEFACENET_DUPLICATE_THRESHOLD ({self.MOBILEFACENET_DUPLICATE_THRESHOLD}) không được nhỏ hơn "
                f"MOBILEFACENET_MATCH_THRESHOLD ({self.MOBILEFACENET_MATCH_THRESHOLD})."
            )
        return self

    @property
    def nguong_khop(self) -> float:
        """Ngưỡng cosine "cùng một người" của mô hình đang dùng (check-in, thử thách, khóa đổi mặt)."""
        if self.FACE_RECOGNIZER == "MOBILEFACENET":
            return self.MOBILEFACENET_MATCH_THRESHOLD
        return self.FACE_MATCH_THRESHOLD

    @property
    def nguong_trung(self) -> float:
        """Ngưỡng kiểm trùng hồ sơ giữa hai tài khoản (BR-26) của mô hình đang dùng."""
        if self.FACE_RECOGNIZER == "MOBILEFACENET":
            return self.MOBILEFACENET_DUPLICATE_THRESHOLD
        return self.FACE_DUPLICATE_THRESHOLD

    @field_validator("FACE_RETENTION_MONTHS")
    @classmethod
    def _kiem_thoi_gian_luu_tru(cls, v: int) -> int:
        if v < 1:
            raise ValueError("FACE_RETENTION_MONTHS phải lớn hơn hoặc bằng 1.")
        return v

    @field_validator("INVITATION_RETENTION_MONTHS")
    @classmethod
    def _kiem_thoi_gian_luu_tru_khach_moi(cls, v: int) -> int:
        if v < 1:
            raise ValueError("INVITATION_RETENTION_MONTHS phải lớn hơn hoặc bằng 1.")
        return v

    # Chống giả mạo THỤ ĐỘNG ở cửa sự kiện (docs/09 mục 3.5, N11, BR-77): MiniFASNetV2 đoán mặt thật / ảnh in / màn
    # hình từ MỘT khung, không cần động tác. Phải đạt ngưỡng ở ít nhất PASSIVE_LIVENESS_FRAMES khung trong
    # PASSIVE_LIVENESS_WINDOW_SECONDS mới ghi nhận — một khung may mắn của tấm ảnh không đủ.
    PASSIVE_LIVENESS_MODEL_FILENAME: str = "minifasnet_v2.onnx"
    PASSIVE_LIVENESS_THRESHOLD: float = 0.8
    PASSIVE_LIVENESS_FRAMES: int = 2
    PASSIVE_LIVENESS_WINDOW_SECONDS: float = 3.0
    # Chế độ chống giả mạo mặc định của PHIÊN MỚI ở mỗi cửa: PASSIVE (thụ động) | ACTION (có động tác) | OFF.
    DEFAULT_LIVENESS_MODE: str = "PASSIVE"
    # Phiên MỚI có theo dõi check-out (cửa RA) không — mặc định KHÔNG: chỉ check-in (docs/09 mục 3.7, BR-79). Trưởng
    # ban bật ở màn check-in khi cần ra / vào.
    DEFAULT_CHECKOUT_ENABLED: bool = False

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

    # Bản deploy (C1, 23/11/2026): một container phục vụ CẢ trang React đã build lẫn /api trên CÙNG tên miền — frontend
    # gọi `/api` tương đối và cookie refresh là SameSite=lax, tách hai tên miền thì đăng nhập gãy. Rỗng = tắt
    # (máy dev vẫn chạy frontend bằng Vite như cũ).
    FRONTEND_DIST_DIR: str = ""
    # Trang Swagger /api/docs: bật khi phát triển, tắt trên bản công khai để không phơi toàn bộ danh sách API.
    API_DOCS_ENABLED: bool = True
    # Bản demo công khai (C2): cho phép chạy seed DỮ LIỆU GIẢ khi ENVIRONMENT=production — nhưng chỉ khi có
    # SEED_ADMIN_PASSWORD đủ mạnh, để không ai vào được tài khoản Admin bằng mật khẩu chung "123456".
    DEMO_DEPLOY: bool = False
    SEED_ADMIN_PASSWORD: Optional[str] = None

    @field_validator("FACE_MODEL_DIR", mode="before")
    @classmethod
    def _chuan_hoa_model_dir(cls, v: str | None) -> str:
        if not v:
            return str(Path(__file__).resolve().parents[2] / "ai_models")
        return v


# Khởi tạo một singleton instance để dùng xuyên suốt dự án.
# Thiếu DATABASE_URL / DATABASE_URL_TEST thì báo lỗi rõ ràng ngay lúc khởi động.
settings = Settings()  # type: ignore[call-arg]
