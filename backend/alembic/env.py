"""Cấu hình chạy migration của Alembic.

Chọn database đích (không bao giờ đọc chuỗi kết nối trong alembic.ini):
- mặc định: MIGRATION_DATABASE_URL nếu có (tài khoản chủ bảng — B6), không thì DATABASE_URL (database chạy);
- `alembic -x target=test upgrade head`: DATABASE_URL_TEST (database test);
- test gọi Alembic bằng code và truyền sẵn chuỗi kết nối qua `config.attributes["sqlalchemy.url"]`.
"""

from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.core.config import settings
from app.db.base import Base

# Nạp metadata của models để alembic tự động sinh migration.
# Khi thêm model mới, import module model vào app/models/__init__.py để Base.metadata thấy nó.
import app.models  # noqa: F401

target_metadata = Base.metadata

config = context.config

# Chỉ cấu hình logging khi chạy từ dòng lệnh; gọi từ test thì giữ logging của test.
if config.config_file_name is not None and not config.attributes.get("skip_logging"):
    fileConfig(config.config_file_name, disable_existing_loggers=False)


def _chuoi_ket_noi() -> str:
    """Chuỗi kết nối của database đích (xem docstring đầu tệp)."""
    if config.attributes.get("sqlalchemy.url"):
        return str(config.attributes["sqlalchemy.url"])
    target = context.get_x_argument(as_dictionary=True).get("target", "app")
    if target == "test":
        return settings.DATABASE_URL_TEST
    if target != "app":
        raise ValueError(f"-x target chỉ nhận 'app' hoặc 'test', không nhận '{target}'.")
    # Ứng dụng chạy bằng tài khoản quyền thường (không tạo / sửa bảng được) -> migration dùng tài khoản riêng.
    return settings.MIGRATION_DATABASE_URL or settings.DATABASE_URL


def run_migrations_offline() -> None:
    """Sinh câu SQL mà không cần kết nối database."""
    context.configure(
        url=_chuoi_ket_noi(),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Chạy migration trực tiếp trên database đích."""
    configuration = config.get_section(config.config_ini_section, {})
    configuration["sqlalchemy.url"] = _chuoi_ket_noi()

    connectable = engine_from_config(
        configuration,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
