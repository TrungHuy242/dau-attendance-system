"""che do chong gia mao theo cua: PASSIVE / ACTION / OFF thay hai co bat tat (docs/09 muc 3.5, N11)

Revision ID: d6e7f8a9b0c1
Revises: c5d6e7f8a9b0
Create Date: 2026-11-28 15:00:00.000000

Phiên đã có giữ đúng hành vi cũ: cờ bật (thử thách động tác) -> ACTION, cờ tắt -> OFF. Phiên MỚI mặc định PASSIVE.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd6e7f8a9b0c1'
down_revision: Union[str, Sequence[str], None] = 'c5d6e7f8a9b0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    for cua in ('in', 'out'):
        op.add_column(
            'checkin_sessions',
            sa.Column(f'liveness_mode_{cua}', sa.String(length=10), nullable=False, server_default='PASSIVE'),
        )
        op.execute(
            f"UPDATE checkin_sessions SET liveness_mode_{cua} = "
            f"CASE WHEN liveness_{cua} THEN 'ACTION' ELSE 'OFF' END"
        )
        op.drop_column('checkin_sessions', f'liveness_{cua}')


def downgrade() -> None:
    """Downgrade schema: ACTION / PASSIVE -> bật, OFF -> tắt."""
    for cua in ('in', 'out'):
        op.add_column(
            'checkin_sessions',
            sa.Column(f'liveness_{cua}', sa.Boolean(), nullable=False, server_default=sa.true()),
        )
        op.execute(f"UPDATE checkin_sessions SET liveness_{cua} = (liveness_mode_{cua} <> 'OFF')")
        op.drop_column('checkin_sessions', f'liveness_mode_{cua}')
