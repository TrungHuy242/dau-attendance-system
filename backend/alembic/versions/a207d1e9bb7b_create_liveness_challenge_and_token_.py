"""create_liveness_challenge_and_token_tables

Revision ID: a207d1e9bb7b
Revises: ee9be7a7172c
Create Date: 2026-10-18 23:23:12.053740

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a207d1e9bb7b'
down_revision: Union[str, Sequence[str], None] = 'ee9be7a7172c'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Tạo các bảng face_challenges và liveness_tokens (Chức năng 11)."""
    # 1. Bảng face_challenges
    op.create_table(
        "face_challenges",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("purpose", sa.String(20), nullable=False),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("session_id", sa.String(36), sa.ForeignKey("checkin_sessions.id", ondelete="SET NULL"), nullable=True),
        sa.Column("type", sa.String(20), nullable=False),
        sa.Column("sample_embedding", sa.LargeBinary, nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_face_challenges_user_id", "face_challenges", ["user_id"])
    op.create_index("ix_face_challenges_session_id", "face_challenges", ["session_id"])

    # 2. Bảng liveness_tokens
    op.create_table(
        "liveness_tokens",
        sa.Column("token_hash", sa.String(64), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("sample_embedding", sa.LargeBinary, nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_liveness_tokens_user_id", "liveness_tokens", ["user_id"])


def downgrade() -> None:
    """Xóa các bảng liveness_tokens và face_challenges."""
    op.drop_index("ix_liveness_tokens_user_id", table_name="liveness_tokens")
    op.drop_table("liveness_tokens")
    op.drop_index("ix_face_challenges_session_id", table_name="face_challenges")
    op.drop_index("ix_face_challenges_user_id", table_name="face_challenges")
    op.drop_table("face_challenges")
