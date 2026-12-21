"""Tables owned by the Forge integration. Created by the existing ``init_db`` ``create_all``."""
from datetime import datetime
from typing import Optional

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models import Base, UTCDateTime, new_id, utcnow


class ForgeProjectLink(Base):
    __tablename__ = "forge_project_links"
    __table_args__ = (UniqueConstraint("installation_id", "jira_project_key", name="uq_forge_link_project"),)

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("fpl"))
    installation_id: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    cloud_id: Mapped[Optional[str]] = mapped_column(String(100))
    jira_project_key: Mapped[str] = mapped_column(String(50), nullable=False)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class ForgeIdempotencyKey(Base):
    __tablename__ = "forge_idempotency_keys"
    __table_args__ = (UniqueConstraint("installation_id", "key", name="uq_forge_idempotency"),)

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("fik"))
    installation_id: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    key: Mapped[str] = mapped_column(String(200), nullable=False)
    operation: Mapped[str] = mapped_column(String(60), nullable=False)
    resource_id: Mapped[str] = mapped_column(String(100), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
