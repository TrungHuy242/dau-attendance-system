"""registration_requests table and users.has_password (dang ky qua link / QR, docs/05)

Revision ID: b3c9d2e7a415
Revises: f09b6fb1154a
Create Date: 2026-10-27 08:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b3c9d2e7a415'
down_revision: Union[str, Sequence[str], None] = 'f09b6fb1154a'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # Moi tai khoan da co truoc ban nay deu da dat mat khau -> mac dinh true.
    op.add_column(
        'users',
        sa.Column('has_password', sa.Boolean(), server_default=sa.true(), nullable=False),
    )
    op.create_table('registration_requests',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('event_id', sa.String(length=36), nullable=False),
    sa.Column('email', sa.String(length=255), nullable=False),
    sa.Column('full_name', sa.String(length=255), nullable=False),
    sa.Column('organization', sa.String(length=255), nullable=False),
    sa.Column('phone', sa.String(length=20), nullable=True),
    sa.Column('code_hash', sa.String(length=255), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('failed_attempts', sa.Integer(), nullable=False),
    sa.Column('last_sent_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('client_ip', sa.String(length=45), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
    sa.ForeignKeyConstraint(['event_id'], ['events.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_registration_requests_event_id'), 'registration_requests', ['event_id'], unique=False)
    op.create_index(op.f('ix_registration_requests_email'), 'registration_requests', ['email'], unique=False)
    op.create_index(op.f('ix_registration_requests_client_ip'), 'registration_requests', ['client_ip'], unique=False)
    op.create_index(op.f('ix_registration_requests_created_at'), 'registration_requests', ['created_at'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f('ix_registration_requests_created_at'), table_name='registration_requests')
    op.drop_index(op.f('ix_registration_requests_client_ip'), table_name='registration_requests')
    op.drop_index(op.f('ix_registration_requests_email'), table_name='registration_requests')
    op.drop_index(op.f('ix_registration_requests_event_id'), table_name='registration_requests')
    op.drop_table('registration_requests')
    op.drop_column('users', 'has_password')
