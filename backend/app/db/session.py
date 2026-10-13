"""Quản lý kết nối CSDL và cung cấp Session cho FastAPI."""

from typing import Generator
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session
from app.core.config import settings

# pool_pre_ping=True giúp tự động kết nối lại nếu kết nối DB bị ngắt ngầm
engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,
    echo=False,  # Đổi thành True nếu bạn muốn xem câu lệnh SQL in ra terminal khi dev
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    """Dependency cung cấp session CSDL cho từng request, tự động đóng sau khi xong."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
