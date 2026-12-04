"""M7: ghi mô hình đã tạo ra đặc trưng khuôn mặt (face_profiles.embedding_model)

Revision ID: f9a0b1c2d3e4
Revises: e7f8a9b0c1d2
Create Date: 2026-12-04

Backend chọn được mô hình trích đặc trưng (SFACE / MOBILEFACENET). Vector của hai mô hình khác không gian, nên mỗi hồ
sơ ghi tên mô hình đã tạo ra nó và chỉ được so với hồ sơ cùng mô hình. Mọi hồ sơ có trước đều do SFace tạo.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "f9a0b1c2d3e4"
down_revision: Union[str, Sequence[str], None] = "e7f8a9b0c1d2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "face_profiles",
        sa.Column("embedding_model", sa.String(length=20), nullable=False, server_default="SFACE"),
    )


def downgrade() -> None:
    op.drop_column("face_profiles", "embedding_model")
