"""tai khoan truong cap: drop email_verification_codes, unique users.student_code (docs/06)

Sinh vien khong tu tao tai khoan nua (BR-44) nen khong con ma xac nhan email. Dang nhap bang MSSV
(BR-47) can moi MSSV dung MOT tai khoan (BR-45) — chi muc duy nhat; NULL (giang vien, khach) khong bi rang buoc.

Revision ID: d4a8f2c6e917
Revises: c7e1a4f9d203
Create Date: 2026-10-27 09:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd4a8f2c6e917'
down_revision: Union[str, Sequence[str], None] = 'c7e1a4f9d203'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    trung = op.get_bind().execute(
        sa.text("SELECT student_code FROM users WHERE student_code IS NOT NULL GROUP BY 1 HAVING count(*) > 1")
    ).scalars().all()
    if trung:
        # Khong tu y xoa MSSV cua ai: bao ro de nguoi chay sua tay roi chay lai.
        raise RuntimeError(f"MSSV dang trung giua nhieu tai khoan: {', '.join(trung)}. Sua truoc khi nang cap.")
    op.create_index('ix_users_student_code', 'users', ['student_code'], unique=True)

    op.drop_index('ix_email_verification_codes_user_id', table_name='email_verification_codes')
    op.drop_table('email_verification_codes')


def downgrade() -> None:
    """Downgrade schema."""
    op.create_table(
        'email_verification_codes',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('user_id', sa.String(length=36), nullable=False),
        sa.Column('code_hash', sa.String(length=255), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('failed_attempts', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(
        'ix_email_verification_codes_user_id', 'email_verification_codes', ['user_id'], unique=True
    )
    op.drop_index('ix_users_student_code', table_name='users')
