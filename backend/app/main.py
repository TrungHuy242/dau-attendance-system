"""Entrypoint chính khởi chạy ứng dụng FastAPI."""

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.health import router as health_router
from app.core.config import settings
from app.core.errors import register_error_handlers
from app.api.v1.auth import router as auth_router
from app.api.v1.users import router as users_router
from app.api.v1.audit_logs import router as audit_logs_router
from app.api.v1.admin import router as admin_router
from app.api.v1.events import router as events_router
from app.api.v1.registrations import router as registrations_router
from app.api.v1.sessions import router as sessions_router
from app.api.v1.me import router as me_router
from app.api.v1.face_profiles import router as face_profiles_router
from app.api.v1.reports import router as reports_router
from app.api.v1.guest_registrations import router as guest_registrations_router
from app.api.v1.invitations import router as invitations_router
from app.api.v1.gifts import router as gifts_router
from app.api.v1.stations import router as stations_router


logging.basicConfig(
    level=settings.LOG_LEVEL,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)


def create_app() -> FastAPI:
    """Hàm khởi tạo và cấu hình ứng dụng FastAPI."""
    app = FastAPI(
        title="Hệ thống Quản lý sự kiện và Điểm danh Khuôn mặt DAU - Backend API",
        description="API phục vụ quản lý sự kiện và điểm danh khuôn mặt Trường Đại học Kiến trúc Đà Nẵng",
        version="0.1.0",
        docs_url=f"{settings.API_PREFIX}/docs",
        openapi_url=f"{settings.API_PREFIX}/openapi.json",
    )

    # 1. CORS — khi phát triển frontend gọi qua proxy của Vite nên thực tế không cần; chỉ mở cho localhost:5173.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # 2. Đăng ký toàn bộ Error Handlers chuẩn hóa format JSON
    register_error_handlers(app)

    # 3. Gắn các Router API
    app.include_router(health_router, prefix=settings.API_PREFIX)
    app.include_router(auth_router, prefix=settings.API_PREFIX)
    app.include_router(users_router, prefix=settings.API_PREFIX)
    app.include_router(audit_logs_router, prefix=settings.API_PREFIX)
    app.include_router(admin_router, prefix=settings.API_PREFIX)
    app.include_router(events_router, prefix=settings.API_PREFIX)
    app.include_router(registrations_router, prefix=settings.API_PREFIX)
    app.include_router(sessions_router, prefix=settings.API_PREFIX)
    app.include_router(me_router, prefix=settings.API_PREFIX)
    app.include_router(face_profiles_router, prefix=settings.API_PREFIX)
    app.include_router(reports_router, prefix=settings.API_PREFIX)
    app.include_router(guest_registrations_router, prefix=settings.API_PREFIX)
    app.include_router(invitations_router, prefix=settings.API_PREFIX)
    app.include_router(gifts_router, prefix=settings.API_PREFIX)
    app.include_router(stations_router, prefix=settings.API_PREFIX)

    return app



app = create_app()


if __name__ == "__main__":
    import uvicorn

    # Mặc định chỉ nghe 127.0.0.1 (settings.HOST) — không mở backend ra mạng nội bộ.
    uvicorn.run("app.main:app", host=settings.HOST, port=settings.PORT, reload=True)
