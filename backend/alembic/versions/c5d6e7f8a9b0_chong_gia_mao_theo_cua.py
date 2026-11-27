"""chong gia mao theo tung cua: checkin_sessions.liveness_in / liveness_out (docs/09 muc 3.4, N10)

Revision ID: c5d6e7f8a9b0
Revises: b4c5d6e7f8a9
Create Date: 2026-11-28 09:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c5d6e7f8a9b0'
down_revision: Union[str, Sequence[str], None] = 'b4c5d6e7f8a9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema. Mặc định BẬT: phiên cũ giữ nguyên hành vi có thử thách."""
    op.add_column(
        'checkin_sessions', sa.Column('liveness_in', sa.Boolean(), nullable=False, server_default=sa.true())
    )
    op.add_column(
        'checkin_sessions', sa.Column('liveness_out', sa.Boolean(), nullable=False, server_default=sa.true())
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('checkin_sessions', 'liveness_out')
    op.drop_column('checkin_sessions', 'liveness_in')
