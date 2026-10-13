"""Endpoint kiểm tra sức khỏe hệ thống (Health Check)."""

from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db

router = APIRouter(tags=["Health"])


@router.get("/health", summary="Kiểm tra trạng thái server và database")
def check_health(db: Session = Depends(get_db)):
    """Kiểm tra xem backend và database PostgreSQL có đang hoạt động bình thường không."""
    db_status = "connected"
    try:
        # Chạy thử 1 câu truy vấn nhẹ để chắc chắn DB đang phản hồi
        db.execute(text("SELECT 1"))
    except Exception as exc:
        db_status = f"disconnected: {str(exc)}"

    is_healthy = db_status == "connected"
    http_status = status.HTTP_200_OK if is_healthy else status.HTTP_503_SERVICE_UNAVAILABLE

    return JSONResponse(
        status_code=http_status,
        content={
            "status": "healthy" if is_healthy else "unhealthy",
            "database": db_status,
            "environment": settings.ENVIRONMENT,
        },
    )
