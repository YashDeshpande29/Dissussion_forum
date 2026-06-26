"""Notification model – stores notifications for each user."""

from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Integer, String, Text

from app.database import Base


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    userId = Column(Integer, nullable=False, index=True)
    fromUserId = Column(Integer, nullable=True)
    type = Column(String(50), nullable=False)  # e.g. thread_created, like_thread, mention
    message = Column(Text, nullable=False)
    read = Column(Boolean, default=False, nullable=False)
    threadId = Column(Integer, nullable=True)
    commentId = Column(Integer, nullable=True)
    communityId = Column(Integer, nullable=True)
    createdAt = Column(DateTime, default=lambda: datetime.now(timezone.utc))
