"""Quản lý kết nối CSDL và cung cấp Session cho FastAPI."""

from typing import Generator

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings


def make_engine(url: str) -> Engine:
    """Tạo engine cho một chuỗi kết nối. Test dùng hàm này với DATABASE_URL_TEST."""
    # pool_pre_ping=True giúp tự động kết nối lại nếu kết nối DB bị ngắt ngầm
    return create_engine(url, pool_pre_ping=True, echo=False)


engine = make_engine(settings.DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    """Dependency cung cấp session CSDL cho từng request, tự động đóng sau khi xong.

    Test ghi đè dependency này (app.dependency_overrides) để mọi request chạy trên database test.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
