"""ra / vao: bang attendance_movements, huong cua thu thach, nguong du thoi luong (docs/09, 27/11/2026)

- `attendance_movements`: cac luot SAU luot vao dau tien (RA, VAO LAI...). Luot vao dau van la
  `attendance_records.recorded_at`, nen khong can chuyen du lieu cu.
- `face_challenges.direction`: huong cua tram da mo thu thach (IN / OUT); NULL = thu thach cu / ENROLL (= IN).
- `events.min_presence_percent`: BR-66, NULL = khong xet.
Bang moi tu nhan quyen cua nhom `dau_app_quyen` qua default privileges (e5b9c3d7a128).

Revision ID: f1a2b3c4d5e6
Revises: e0f1a2b3c4d5
Create Date: 2026-11-27 09:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f1a2b3c4d5e6'
down_revision: Union[str, Sequence[str], None] = 'e0f1a2b3c4d5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'attendance_movements',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('record_id', sa.String(length=36), nullable=False),
        sa.Column('direction', sa.String(length=3), nullable=False),
        sa.Column('at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('source', sa.String(length=20), nullable=False),
        sa.Column('similarity_score', sa.Float(), nullable=True),
        sa.Column('manual_reason', sa.String(length=50), nullable=True),
        sa.Column('reason_note', sa.String(length=300), nullable=True),
        sa.Column('actor_id', sa.String(length=36), nullable=True),
        sa.Column('actor_name', sa.String(length=255), nullable=True),
        sa.CheckConstraint("direction IN ('IN', 'OUT')", name='ck_attendance_movements_direction'),
        sa.CheckConstraint("source IN ('FACE', 'MANUAL')", name='ck_attendance_movements_source'),
        sa.ForeignKeyConstraint(['record_id'], ['attendance_records.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['actor_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_attendance_movements_record_id', 'attendance_movements', ['record_id'])
    op.add_column('face_challenges', sa.Column('direction', sa.String(length=3), nullable=True))
    op.add_column('events', sa.Column('min_presence_percent', sa.Integer(), nullable=True))
    op.create_check_constraint(
        'ck_events_min_presence_percent',
        'events',
        'min_presence_percent IS NULL OR (min_presence_percent BETWEEN 1 AND 100)',
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint('ck_events_min_presence_percent', 'events', type_='check')
    op.drop_column('events', 'min_presence_percent')
    op.drop_column('face_challenges', 'direction')
    op.drop_index('ix_attendance_movements_record_id', table_name='attendance_movements')
    op.drop_table('attendance_movements')
