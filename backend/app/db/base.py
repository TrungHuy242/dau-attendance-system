"""Lớp DeclarativeBase chuẩn SQLAlchemy 2.0 cho toàn bộ Models."""

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Lớp cơ sở ORM. Mọi bảng trong CSDL sẽ kế thừa lớp này."""
    pass
