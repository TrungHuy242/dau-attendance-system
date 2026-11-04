"""Tạo / đặt lại mật khẩu tài khoản CSDL của ứng dụng (B6, 01/11/2026).

Chạy SAU `alembic upgrade head` (migration e5b9c3d7a128 tạo nhóm quyền `dau_app_quyen`):

    python -m app.commands.tao_tai_khoan_csdl

- Kết nối bằng MIGRATION_DATABASE_URL (tài khoản chủ bảng); không có thì DATABASE_URL — khi đó DATABASE_URL phải
  còn là tài khoản chủ bảng (chạy lệnh này TRƯỚC khi đổi DATABASE_URL sang tài khoản ứng dụng).
- Tên tài khoản: DB_APP_USER (mặc định `dau_app`); mật khẩu: DB_APP_PASSWORD trong .env. KHÔNG in mật khẩu ra màn hình.
- Chạy lại an toàn: tài khoản đã có thì chỉ đặt lại mật khẩu và quyền.
"""

import sys

from psycopg import sql
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url

from app.core.config import settings

# Windows: đầu ra chuyển hướng mặc định cp1252, in tiếng Việt có dấu sẽ vỡ (cùng cách với seed.py).
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

NHOM = "dau_app_quyen"


def tao_tai_khoan() -> int:
    if not settings.DB_APP_PASSWORD:
        print("LỖI: chưa có DB_APP_PASSWORD trong .env — đặt mật khẩu cho tài khoản ứng dụng rồi chạy lại.")
        return 1
    url_chu = settings.MIGRATION_DATABASE_URL or settings.DATABASE_URL
    if make_url(url_chu).username == settings.DB_APP_USER:
        print("LỖI: cần chuỗi kết nối của tài khoản chủ bảng — đặt MIGRATION_DATABASE_URL trong .env.")
        return 1

    engine = create_engine(url_chu)
    ket_noi = engine.raw_connection()
    try:
        cur = ket_noi.cursor()
        cur.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (NHOM,))
        if cur.fetchone() is None:
            print(f"LỖI: chưa có nhóm quyền {NHOM} — chạy `alembic upgrade head` trước.")
            return 1
        cur.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (settings.DB_APP_USER,))
        da_co = cur.fetchone() is not None
        lenh = "ALTER ROLE {} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD {}" if da_co else (
            "CREATE ROLE {} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD {}"
        )
        # Ghép tên và mật khẩu bằng psycopg.sql: không nối chuỗi tay, không lộ mật khẩu vào log.
        cur.execute(sql.SQL(lenh).format(sql.Identifier(settings.DB_APP_USER), sql.Literal(settings.DB_APP_PASSWORD)))
        cur.execute(sql.SQL("GRANT {} TO {}").format(sql.Identifier(NHOM), sql.Identifier(settings.DB_APP_USER)))
        ten_csdl = make_url(url_chu).database
        cur.execute(
            sql.SQL("GRANT CONNECT ON DATABASE {} TO {}").format(sql.Identifier(ten_csdl), sql.Identifier(settings.DB_APP_USER))
        )
        ket_noi.commit()
    finally:
        ket_noi.close()
        engine.dispose()

    print(f"Đã {'cập nhật' if da_co else 'tạo'} tài khoản CSDL '{settings.DB_APP_USER}' (nhóm {NHOM}) trên '{ten_csdl}'.")
    print("Tiếp theo: đổi DATABASE_URL trong .env sang tài khoản này rồi khởi động lại backend.")
    return 0


if __name__ == "__main__":
    sys.exit(tao_tai_khoan())
