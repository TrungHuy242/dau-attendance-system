"""users_roles_jsonb - doi cot users.roles tu JSON sang JSONB (loc "co chua" bang @>)

Revision ID: 7a2e4c6b8d10
Revises: cb576447d63d
Create Date: 2026-10-15 11:40:00.000000

"""
from typing import Sequence, Union

from alembic import op


revision: str = "7a2e4c6b8d10"
down_revision: Union[str, Sequence[str], None] = "cb576447d63d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TABLE users ALTER COLUMN roles TYPE JSONB USING roles::jsonb")


def downgrade() -> None:
    op.execute("ALTER TABLE users ALTER COLUMN roles TYPE JSON USING roles::json")
