from sqlalchemy import TEXT, Column, Integer, String, Text, DateTime, ARRAY
from sqlalchemy.sql import func
from app.database import Base


class Thread(Base):
    __tablename__ = "threads"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    title = Column(String, nullable=False)
    content = Column(Text, default="")
    photo = Column(TEXT, nullable=True)
    tags = Column(ARRAY(String), default=[])
    userId = Column(Integer, nullable=False, index=True)
    communityId = Column(Integer, nullable=False, index=True)
    createdAt = Column(DateTime(timezone=True), server_default=func.now())
    updatedAt = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
