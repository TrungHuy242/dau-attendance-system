"""add event gifts and receipts table

Revision ID: d9e0f1a2b3c4
Revises: c8d9e0f1a2b3
Create Date: 2026-11-13 19:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd9e0f1a2b3c4'
down_revision: Union[str, Sequence[str], None] = 'c8d9e0f1a2b3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

NHOM = "dau_app_quyen"


def upgrade() -> None:
    """Upgrade schema."""
    # 1. Thêm has_gifts và gift_quantity vào bảng events
    op.add_column('events', sa.Column('has_gifts', sa.Boolean(), server_default=sa.text('false'), nullable=False))
    op.add_column('events', sa.Column('gift_quantity', sa.Integer(), nullable=True))
    op.create_check_constraint(
        'chk_events_gift_quantity_positive',
        'events',
        'gift_quantity IS NULL OR gift_quantity > 0',
    )

    # 2. Tạo bảng event_gift_receipts
    op.create_table(
        'event_gift_receipts',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('event_id', sa.String(length=36), nullable=False),
        sa.Column('participant_id', sa.String(length=36), nullable=False),
        sa.Column('given_by_id', sa.String(length=36), nullable=False),
        sa.Column('given_by_name', sa.String(length=255), nullable=False),
        sa.Column('given_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['event_id'], ['events.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['given_by_id'], ['users.id']),
        sa.ForeignKeyConstraint(['participant_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('event_id', 'participant_id', name='uq_event_gift_receipts_event_participant'),
    )
    op.create_index(op.f('ix_event_gift_receipts_event_id'), 'event_gift_receipts', ['event_id'], unique=False)
    op.create_index(op.f('ix_event_gift_receipts_participant_id'), 'event_gift_receipts', ['participant_id'], unique=False)

    # 3. Cấp quyền cho nhóm dau_app_quyen
    op.execute(
        f"""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{NHOM}') THEN
                GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE event_gift_receipts TO {NHOM};
            END IF;
        END $$;
        """
    )


def downgrade() -> None:
    """Downgrade schema."""
    # 1. Thu hồi quyền trên bảng event_gift_receipts
    op.execute(
        f"""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{NHOM}') THEN
                REVOKE ALL ON TABLE event_gift_receipts FROM {NHOM};
            END IF;
        END $$;
        """
    )
    # 2. Xóa bảng event_gift_receipts
    op.drop_index(op.f('ix_event_gift_receipts_participant_id'), table_name='event_gift_receipts')
    op.drop_index(op.f('ix_event_gift_receipts_event_id'), table_name='event_gift_receipts')
    op.drop_table('event_gift_receipts')

    # 3. Xóa ràng buộc và các cột trên bảng events
    op.drop_constraint('chk_events_gift_quantity_positive', 'events', type_='check')
    op.drop_column('events', 'gift_quantity')
    op.drop_column('events', 'has_gifts')

