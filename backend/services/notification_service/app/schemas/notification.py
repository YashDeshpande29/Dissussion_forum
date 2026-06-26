from datetime import datetime
from typing import Optional

from pydantic import BaseModel


class NotificationResponse(BaseModel):
    id: int
    userId: int
    fromUserId: Optional[int] = None
    fromUsername: Optional[str] = None  # enriched from auth service
    type: str
    message: str
    read: bool
    threadId: Optional[int] = None
    commentId: Optional[int] = None
    communityId: Optional[int] = None
    createdAt: datetime

    class Config:
        from_attributes = True


class UnreadCountResponse(BaseModel):
    count: int
