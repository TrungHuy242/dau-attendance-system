"""create_attendance_changes_table

Revision ID: 7001c1d9dc77
Revises: e45a87cdac83
Create Date: 2026-10-18 20:11:14.099310

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '7001c1d9dc77'
down_revision: Union[str, Sequence[str], None] = 'e45a87cdac83'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Tạo bảng attendance_changes (Chức năng 9 - BR-18, BR-19)
    op.create_table(
        "attendance_changes",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("record_id", sa.String(length=36), nullable=False),
        sa.Column("field", sa.String(length=50), nullable=False),
        sa.Column("old_value", sa.String(length=255), nullable=True),
        sa.Column("new_value", sa.String(length=255), nullable=True),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("face_correction_kind", sa.String(length=50), nullable=True),
        sa.Column("changed_by_id", sa.String(length=36), nullable=False),
        sa.Column("changed_by_name", sa.String(length=255), nullable=False),
        sa.Column("changed_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["changed_by_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["record_id"], ["attendance_records.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_attendance_changes_record_id", "attendance_changes", ["record_id"], unique=False)

    # 2. Tạo function và trigger chặn UPDATE trên bảng attendance_changes.
    # LƯU Ý QUAN TRỌNG:
    # - Chặn UPDATE: lịch sử sửa kết quả điểm danh một khi đã ghi thì không được phép sửa đổi.
    # - KHÔNG chặn DELETE: vì khi chạy seed hoặc quản trị xóa phiên check-in / sự kiện,
    #   việc đó xóa dây chuyền (CASCADE) phiên -> bản ghi -> lịch sử sửa. Nếu chặn DELETE
    #   thì lệnh seed hoặc xóa phiên sẽ bị hỏng.
    op.execute(
        """
        CREATE OR REPLACE FUNCTION prevent_attendance_change_update()
        RETURNS TRIGGER AS $$
        BEGIN
            RAISE EXCEPTION 'Bang attendance_changes khong cho phep UPDATE';
        END;
        $$ LANGUAGE plpgsql;

        CREATE TRIGGER trg_attendance_changes_no_update
        BEFORE UPDATE ON attendance_changes
        FOR EACH ROW
        EXECUTE FUNCTION prevent_attendance_change_update();
        """
    )


def downgrade() -> None:
    # Xóa trigger và function trước, rồi xóa bảng
    op.execute(
        """
        DROP TRIGGER IF EXISTS trg_attendance_changes_no_update ON attendance_changes;
        DROP FUNCTION IF EXISTS prevent_attendance_change_update();
        """
    )
    op.drop_index("ix_attendance_changes_record_id", table_name="attendance_changes")
    op.drop_table("attendance_changes")

