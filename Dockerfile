# Bản deploy MỘT container (C1, 23/11/2026): trang React đã build + FastAPI trên cùng tên miền.
# Vì sao một container: frontend gọi `/api` tương đối và cookie refresh là SameSite=lax — tách frontend/backend ra hai
# tên miền thì đăng nhập gãy. Xem backend/app/main.py `_gan_trang_tinh`.
#
#   docker build -t dau-diem-danh .
#   docker run --env-file deploy/.env.production -p 8080:8080 dau-diem-danh
#
# KHÔNG chép .env, dữ liệu khuôn mặt hay CSDL vào ảnh (.dockerignore chặn). Bí mật truyền lúc chạy bằng biến môi trường.

# ---------- Tầng 1: build frontend ----------
FROM node:22-alpine AS frontend
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---------- Tầng 2: chạy backend ----------
# bookworm: giữ tên gói libglib2.0-0 (Debian mới đổi tên) — OpenCV cần libGL + glib; MediaPipe Face Landmarker nạp
# thêm libEGL / libGLES lúc tạo engine (thiếu thì /recognize trả 500 "libEGL.so.1: cannot open shared object file").
FROM python:3.12-slim-bookworm AS app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1
RUN apt-get update \
 && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libegl1 libgles2 \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install -r requirements.txt

# Mô hình AI không nằm trong git (backend/.gitignore) — tải lúc build, lệnh tự kiểm SHA-256 và dừng nếu sai.
# Tầng riêng, trước khi chép code: sửa code không phải tải lại 41 MB.
COPY backend/app/__init__.py ./app/__init__.py
COPY backend/app/commands/tai_mo_hinh.py ./app/commands/tai_mo_hinh.py
RUN python -m app.commands.tai_mo_hinh

COPY backend/alembic.ini ./
COPY backend/alembic ./alembic
COPY backend/app ./app
COPY --from=frontend /src/frontend/dist ./frontend_dist

# Không chạy bằng root. /app/do_lieu: thư mục số liệu đo (N13) — tạo sẵn để volume nhận quyền của user dau.
RUN mkdir -p /app/do_lieu && useradd --create-home --uid 10001 dau && chown -R dau:dau /app
USER dau

ENV ENVIRONMENT=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    FRONTEND_DIST_DIR=/app/frontend_dist \
    API_DOCS_ENABLED=false
EXPOSE 8080

# Nâng CSDL lên bản mới nhất rồi mới nhận yêu cầu. --proxy-headers: chạy sau Caddy / Cloudflare thì lấy IP thật của
# người dùng từ X-Forwarded-For (giới hạn đăng ký khách theo IP, docs/05) và biết yêu cầu gốc là HTTPS.
# Cổng đọc từ $PORT: nền tảng PaaS (ZCloudViet đặt PORT=3000) ghi đè; VPS + Caddy giữ mặc định 8080 ở ENV trên.
CMD ["sh", "-c", "python -m alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080} --proxy-headers --forwarded-allow-ips='*'"]
