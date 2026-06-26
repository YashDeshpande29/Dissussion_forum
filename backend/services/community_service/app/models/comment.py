import re
from sqlalchemy import Column, Integer, Text, DateTime
from sqlalchemy.sql import func
from app.database import Base


class Comment(Base):
    __tablename__ = "comments"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    content = Column(Text, nullable=False)
    userId = Column(Integer, nullable=False, index=True)
    threadId = Column(Integer, nullable=False, index=True)
    parentId = Column(Integer, nullable=True, index=True)
    createdAt = Column(DateTime(timezone=True), server_default=func.now())
    updatedAt = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    @staticmethod
    def extract_mentions(content: str) -> list[str]:
        """Extract @username mentions (alphanumeric + underscore per auth schema). Deduplicated."""
        seen: set[str] = set()
        out: list[str] = []
        for m in re.findall(r"@(\w+)", content or ""):
            key = m.lower()
            if key not in seen:
                seen.add(key)
                out.append(m)
        return out
