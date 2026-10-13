"""Endpoint kiểm tra sức khỏe hệ thống (Health Check)."""

import logging

from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db

router = APIRouter(tags=["Health"])
logger = logging.getLogger("app.health")


@router.get("/health", summary="Kiểm tra trạng thái server và database")
def check_health(db: Session = Depends(get_db)) -> JSONResponse:
    """Kiểm tra backend và database PostgreSQL có đang hoạt động bình thường không.

    Mất kết nối database -> 503 và chỉ báo `disconnected`. Câu lỗi gốc có thể chứa tên máy chủ,
    tài khoản database nên CHỈ ghi vào log, không gửi ra ngoài.
    """
    try:
        # Chạy thử 1 câu truy vấn nhẹ để chắc chắn DB đang phản hồi
        db.execute(text("SELECT 1"))
        ket_noi = True
    except Exception:
        logger.warning("Health check: không kết nối được database", exc_info=True)
        ket_noi = False

    return JSONResponse(
        status_code=status.HTTP_200_OK if ket_noi else status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "status": "healthy" if ket_noi else "unhealthy",
            "database": "connected" if ket_noi else "disconnected",
            "environment": settings.ENVIRONMENT,
        },
    )
