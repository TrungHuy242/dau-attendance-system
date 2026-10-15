"""create_registrations_table

Revision ID: e493260793d5
Revises: fffd53350328
Create Date: 2026-10-15 13:12:21.196583

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e493260793d5'
down_revision: Union[str, Sequence[str], None] = 'fffd53350328'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "registrations",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("event_id", sa.String(length=36), nullable=False),
        sa.Column("participant_id", sa.String(length=36), nullable=False),
        sa.Column("registered_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["event_id"], ["events.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["participant_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("event_id", "participant_id", name="uq_registrations_event_participant"),
    )
    op.create_index("ix_registrations_event_id", "registrations", ["event_id"], unique=False)
    op.create_index("ix_registrations_participant_id", "registrations", ["participant_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_registrations_participant_id", table_name="registrations")
    op.drop_index("ix_registrations_event_id", table_name="registrations")
    op.drop_table("registrations")
