"""quyen CSDL cho ung dung: nhom dau_app_quyen chi doc + ghi them tren nhat ky (B6, 01/11/2026)

Ung dung KHONG chay bang `postgres` nua (xem README muc "Tai khoan CSDL cho ung dung"): tai khoan dang nhap cua ung
dung thuoc nhom `dau_app_quyen` duoi day.
- `audit_logs`, `attendance_changes`: CHI SELECT + INSERT -> "chi ghi them" duoc CSDL bao dam, khong chi trigger.
- Cac bang khac: SELECT, INSERT, UPDATE, DELETE.
- KHONG bang nao co TRUNCATE; `alembic_version` chi doc. Bang tao sau nay tu nhan dung quyen (default privileges).
Role la doi tuong cua ca cum PostgreSQL (dung chung cho CSDL chay va CSDL test) nen tao co dieu kien.

Revision ID: e5b9c3d7a128
Revises: d4a8f2c6e917
Create Date: 2026-11-01 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'e5b9c3d7a128'
down_revision: Union[str, Sequence[str], None] = 'd4a8f2c6e917'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

NHOM = "dau_app_quyen"
CHI_GHI_THEM = ("audit_logs", "attendance_changes")


def upgrade() -> None:
    """Upgrade schema."""
    op.execute(
        f"""
        DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{NHOM}') THEN
                CREATE ROLE {NHOM} NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
            END IF;
        END $$;
        """
    )
    op.execute(f"GRANT USAGE ON SCHEMA public TO {NHOM}")
    op.execute(f"GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO {NHOM}")
    op.execute(f"REVOKE UPDATE, DELETE ON {', '.join(CHI_GHI_THEM)} FROM {NHOM}")
    op.execute(f"REVOKE INSERT, UPDATE, DELETE ON alembic_version FROM {NHOM}")
    op.execute(f"GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO {NHOM}")
    # Bang / sequence tao boi migration sau nay (chay bang tai khoan migration) tu cap quyen thuong cho nhom.
    op.execute(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {NHOM}")
    op.execute(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO {NHOM}")


def downgrade() -> None:
    """Downgrade schema."""
    op.execute(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM {NHOM}")
    op.execute(f"ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM {NHOM}")
    op.execute(f"REVOKE ALL ON ALL TABLES IN SCHEMA public FROM {NHOM}")
    op.execute(f"REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM {NHOM}")
    op.execute(f"REVOKE USAGE ON SCHEMA public FROM {NHOM}")
    # Role dung chung ca cum: CSDL khac con cap quyen thi khong xoa duoc — bo qua, chi go quyen trong CSDL nay.
    op.execute(
        f"""
        DO $$ BEGIN
            DROP ROLE IF EXISTS {NHOM};
        EXCEPTION WHEN dependent_objects_still_exist THEN NULL;
        END $$;
        """
    )
