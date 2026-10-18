"""create_face_profile_tables

Revision ID: ee9be7a7172c
Revises: 7001c1d9dc77
Create Date: 2026-10-18 21:40:30.929521

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'ee9be7a7172c'
down_revision: Union[str, Sequence[str], None] = '7001c1d9dc77'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Tạo các bảng face_profiles, face_consents, face_verifications (Chức năng 10)."""
    # 1. Bảng face_profiles
    op.create_table(
        "face_profiles",
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("status", sa.String(30), nullable=False, server_default="NOT_ENROLLED"),
        sa.Column("method", sa.String(20), nullable=True),
        sa.Column("embedding", sa.LargeBinary, nullable=True),
        sa.Column("version", sa.Integer, nullable=False, server_default="0"),
        sa.Column("has_consent", sa.Boolean, nullable=False, server_default="false"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_face_profiles_status", "face_profiles", ["status"])

    # 2. Bảng face_consents
    op.create_table(
        "face_consents",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("version", sa.String(50), nullable=False),
        sa.Column("method", sa.String(20), nullable=False),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_face_consents_user_id", "face_consents", ["user_id"])

    # 3. Bảng face_verifications
    op.create_table(
        "face_verifications",
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("reason", sa.String(30), nullable=False),
        sa.Column("method", sa.String(20), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("matched_user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("similarity", sa.Float, nullable=True),
    )


def downgrade() -> None:
    """Xóa các bảng face_verifications, face_consents, face_profiles."""
    op.drop_table("face_verifications")
    op.drop_index("ix_face_consents_user_id", table_name="face_consents")
    op.drop_table("face_consents")
    op.drop_index("ix_face_profiles_status", table_name="face_profiles")
    op.drop_table("face_profiles")
