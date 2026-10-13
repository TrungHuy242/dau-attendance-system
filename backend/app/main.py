"""Entrypoint chính khởi chạy ứng dụng FastAPI."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.health import router as health_router
from app.core.config import settings
from app.core.errors import register_error_handlers


def create_app() -> FastAPI:
    """Hàm khởi tạo và cấu hình ứng dụng FastAPI."""
    app = FastAPI(
        title="Hệ thống Quản lý sự kiện và Điểm danh Khuôn mặt DAU - Backend API",
        description="API phục vụ quản lý sự kiện và điểm danh khuôn mặt Trường Đại học Kiến trúc Đà Nẵng",
        version="0.1.0",
        docs_url=f"{settings.API_PREFIX}/docs",
        openapi_url=f"{settings.API_PREFIX}/openapi.json",
    )

    # 1. Cấu hình CORS để frontend React gọi được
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

    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=settings.PORT, reload=True)
