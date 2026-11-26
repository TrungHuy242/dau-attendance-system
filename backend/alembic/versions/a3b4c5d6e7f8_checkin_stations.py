"""tram camera: bang checkin_stations, attendance_movements.station_id (docs/09 muc 3, 27/11/2026)

Revision ID: a3b4c5d6e7f8
Revises: f1a2b3c4d5e6
Create Date: 2026-11-27 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a3b4c5d6e7f8'
down_revision: Union[str, Sequence[str], None] = 'f1a2b3c4d5e6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'checkin_stations',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('session_id', sa.String(length=36), nullable=False),
        sa.Column('direction', sa.String(length=3), nullable=False),
        sa.Column('label', sa.String(length=60), nullable=False),
        sa.Column('pair_code_hash', sa.String(length=64), nullable=True),
        sa.Column('pair_expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('token_hash', sa.String(length=64), nullable=True),
        sa.Column('created_by_id', sa.String(length=36), nullable=False),
        sa.Column('created_by_name', sa.String(length=255), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('paired_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('last_seen_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("direction IN ('IN', 'OUT')", name='ck_checkin_stations_direction'),
        sa.ForeignKeyConstraint(['session_id'], ['checkin_sessions.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('pair_code_hash', name='uq_checkin_stations_pair_code_hash'),
        sa.UniqueConstraint('token_hash', name='uq_checkin_stations_token_hash'),
    )
    op.create_index('ix_checkin_stations_session_id', 'checkin_stations', ['session_id'])
    op.add_column('attendance_movements', sa.Column('station_id', sa.String(length=36), nullable=True))
    op.create_foreign_key(
        'fk_attendance_movements_station_id',
        'attendance_movements',
        'checkin_stations',
        ['station_id'],
        ['id'],
        ondelete='SET NULL',
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint('fk_attendance_movements_station_id', 'attendance_movements', type_='foreignkey')
    op.drop_column('attendance_movements', 'station_id')
    op.drop_index('ix_checkin_stations_session_id', table_name='checkin_stations')
    op.drop_table('checkin_stations')
