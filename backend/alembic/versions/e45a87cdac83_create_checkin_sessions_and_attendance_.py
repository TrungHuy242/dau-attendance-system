"""create_checkin_sessions_and_attendance_records

Revision ID: e45a87cdac83
Revises: e493260793d5
Create Date: 2026-10-15 13:58:05.334423

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e45a87cdac83'
down_revision: Union[str, Sequence[str], None] = 'e493260793d5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "checkin_sessions",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("event_id", sa.String(length=36), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("opened_by_id", sa.String(length=36), nullable=False),
        sa.Column("opened_by_name", sa.String(length=255), nullable=False),
        sa.Column("opened_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["event_id"], ["events.id"]),
        sa.ForeignKeyConstraint(["opened_by_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("event_id", name="uq_checkin_sessions_event_id"),
    )
    op.create_index("ix_checkin_sessions_event_id", "checkin_sessions", ["event_id"], unique=True)

    op.create_table(
        "attendance_records",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("session_id", sa.String(length=36), nullable=False),
        sa.Column("participant_id", sa.String(length=36), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("source", sa.String(length=20), nullable=True),
        sa.Column("manual_reason", sa.String(length=50), nullable=True),
        sa.Column("reason_note", sa.String(length=300), nullable=True),
        sa.Column("similarity_score", sa.Float(), nullable=True),
        sa.Column("liveness_passed", sa.Boolean(), nullable=True),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("has_corrections", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("identity_verified", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.ForeignKeyConstraint(["participant_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["session_id"], ["checkin_sessions.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("session_id", "participant_id", name="uq_attendance_session_participant"),
    )
    op.create_index("ix_attendance_records_participant_id", "attendance_records", ["participant_id"], unique=False)
    op.create_index("ix_attendance_records_session_id", "attendance_records", ["session_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_attendance_records_session_id", table_name="attendance_records")
    op.drop_index("ix_attendance_records_participant_id", table_name="attendance_records")
    op.drop_table("attendance_records")
    op.drop_index("ix_checkin_sessions_event_id", table_name="checkin_sessions")
    op.drop_table("checkin_sessions")
