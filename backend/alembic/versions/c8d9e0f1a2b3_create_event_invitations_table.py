"""create event_invitations table and grant permissions to dau_app_quyen

Revision ID: c8d9e0f1a2b3
Revises: b7c8d9e0f1a2
Create Date: 2026-11-13 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c8d9e0f1a2b3'
down_revision: Union[str, Sequence[str], None] = 'b7c8d9e0f1a2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

NHOM = "dau_app_quyen"


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'event_invitations',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('event_id', sa.String(length=36), nullable=False),
        sa.Column('full_name', sa.String(length=255), nullable=False),
        sa.Column('email', sa.String(length=255), nullable=False),
        sa.Column('organization', sa.String(length=255), nullable=False),
        sa.Column('note', sa.String(length=500), nullable=True),
        sa.Column('created_by_id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint('email = lower(email)', name='chk_event_invitations_email_lower'),
        sa.ForeignKeyConstraint(['created_by_id'], ['users.id']),
        sa.ForeignKeyConstraint(['event_id'], ['events.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('event_id', 'email', name='uq_event_invitations_event_email'),
    )
    op.create_index(op.f('ix_event_invitations_event_id'), 'event_invitations', ['event_id'], unique=False)
    op.create_index(op.f('ix_event_invitations_email'), 'event_invitations', ['email'], unique=False)

    # Cấp quyền cho nhóm dau_app_quyen
    op.execute(
        f"""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{NHOM}') THEN
                GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE event_invitations TO {NHOM};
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
                REVOKE ALL ON TABLE event_invitations FROM {NHOM};
            END IF;
        END $$;
        """
    )
    op.drop_index(op.f('ix_event_invitations_email'), table_name='event_invitations')
    op.drop_index(op.f('ix_event_invitations_event_id'), table_name='event_invitations')
    op.drop_table('event_invitations')

