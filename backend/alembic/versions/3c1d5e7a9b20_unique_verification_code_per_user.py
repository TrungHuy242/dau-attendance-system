"""unique_verification_code_per_user - moi nguoi toi da mot ma xac nhan con hieu luc

Revision ID: 3c1d5e7a9b20
Revises: f8279b77b951
Create Date: 2026-10-14 20:10:00.000000

"""
from typing import Sequence, Union

from alembic import op


revision: str = "3c1d5e7a9b20"
down_revision: Union[str, Sequence[str], None] = "f8279b77b951"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Doi chi muc user_id thuong thanh chi muc DUY NHAT (giu ma moi nhat neu dang co ma trung)."""
    op.execute(
        """
        DELETE FROM email_verification_codes a
        USING email_verification_codes b
        WHERE a.user_id = b.user_id AND a.created_at < b.created_at
        """
    )
    op.drop_index("ix_email_verification_codes_user_id", table_name="email_verification_codes")
    op.create_index("ix_email_verification_codes_user_id", "email_verification_codes", ["user_id"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_email_verification_codes_user_id", table_name="email_verification_codes")
    op.create_index("ix_email_verification_codes_user_id", "email_verification_codes", ["user_id"], unique=False)
