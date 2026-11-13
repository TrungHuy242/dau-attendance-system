"""create event_members table and grant permissions to dau_app_quyen

Revision ID: b7c8d9e0f1a2
Revises: e5b9c3d7a128
Create Date: 2026-11-13 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b7c8d9e0f1a2'
down_revision: Union[str, Sequence[str], None] = 'e5b9c3d7a128'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

NHOM = "dau_app_quyen"


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'event_members',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('event_id', sa.String(length=36), nullable=False),
        sa.Column('user_id', sa.String(length=36), nullable=False),
        sa.Column('team', sa.String(length=20), nullable=False),
        sa.Column('added_by_id', sa.String(length=36), nullable=False),
        sa.Column('added_at', sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("team IN ('OPERATIONS', 'GUESTS')", name='chk_event_members_team'),
        sa.ForeignKeyConstraint(['added_by_id'], ['users.id']),
        sa.ForeignKeyConstraint(['event_id'], ['events.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('event_id', 'user_id', name='uq_event_members_event_user'),
    )
    op.create_index(op.f('ix_event_members_event_id'), 'event_members', ['event_id'], unique=False)
    op.create_index(op.f('ix_event_members_user_id'), 'event_members', ['user_id'], unique=False)

    # Cấp quyền cho nhóm dau_app_quyen
    op.execute(
        f"""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{NHOM}') THEN
                GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE event_members TO {NHOM};
            END IF;
        END $$;
        """
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.execute(
        f"""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{NHOM}') THEN
                REVOKE ALL ON TABLE event_members FROM {NHOM};
            END IF;
        END $$;
        """
    )
    op.drop_index(op.f('ix_event_members_user_id'), table_name='event_members')
    op.drop_index(op.f('ix_event_members_event_id'), table_name='event_members')
    op.drop_table('event_members')

