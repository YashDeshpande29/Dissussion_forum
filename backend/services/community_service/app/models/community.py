from sqlalchemy import Column, ForeignKey, Integer, String, Text, DateTime, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database import Base


class Community(Base):
    __tablename__ = "communities"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, unique=True, nullable=False, index=True)
    displayName = Column(String, nullable=False)
    description = Column(Text, default="")
    avatar = Column(String, default="")
    banner = Column(String, default="")
    rules = Column(Text, default="")
    creatorId = Column(Integer, nullable=True)
    createdAt = Column(DateTime(timezone=True), server_default=func.now())
    updatedAt = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    members = relationship("CommunityMember", back_populates="community", cascade="all, delete-orphan")


class CommunityMember(Base):
    __tablename__ = "community_members"
    __table_args__ = (
        UniqueConstraint("userId", "communityId", name="uq_user_community"),
    )

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    userId = Column(Integer, nullable=False, index=True)
    communityId = Column(Integer, ForeignKey("communities.id"), nullable=False, index=True)
    role = Column(String, default="member", nullable=False)
    joinedAt = Column(DateTime(timezone=True), server_default=func.now())

    community = relationship("Community", back_populates="members")
