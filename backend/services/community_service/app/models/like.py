from sqlalchemy import Column, Integer, DateTime, UniqueConstraint
from sqlalchemy.sql import func
from app.database import Base


class Like(Base):
    __tablename__ = "likes"
    __table_args__ = (
        UniqueConstraint("userId", "threadId", name="uq_user_thread_like"),
        UniqueConstraint("userId", "commentId", name="uq_user_comment_like"),
    )

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    userId = Column(Integer, nullable=False, index=True)
    threadId = Column(Integer, nullable=True, index=True)
    commentId = Column(Integer, nullable=True, index=True)
    createdAt = Column(DateTime(timezone=True), server_default=func.now())
