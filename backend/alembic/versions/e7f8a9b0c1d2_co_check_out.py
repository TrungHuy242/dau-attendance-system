"""co check-out: phien chi check-in mac dinh, Truong ban bat theo doi ra / vao (docs/09 muc 3.7, BR-79)

Revision ID: e7f8a9b0c1d2
Revises: d6e7f8a9b0c1
Create Date: 2026-12-02 10:00:00.000000

Phiên MỚI mặc định chỉ check-in (false). Phiên đã có lượt RA hoặc trạm cửa RA thì bật (true) để giữ đúng hành vi cũ —
báo cáo vẫn hiện "Về sớm" / "Không ghi giờ ra" như trước khi có cột này.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e7f8a9b0c1d2'
down_revision: Union[str, Sequence[str], None] = 'd6e7f8a9b0c1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column(
        'checkin_sessions',
        sa.Column('checkout_enabled', sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.execute(
        """
        UPDATE checkin_sessions s SET checkout_enabled = TRUE
        WHERE EXISTS (
            SELECT 1 FROM attendance_movements m JOIN attendance_records r ON r.id = m.record_id
            WHERE r.session_id = s.id AND m.direction = 'OUT'
        ) OR EXISTS (
            SELECT 1 FROM checkin_stations t WHERE t.session_id = s.id AND t.direction = 'OUT'
        )
        """
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('checkin_sessions', 'checkout_enabled')
