from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict


class CommentCreate(BaseModel):
    content: str = Field(min_length=1, max_length=10000)
    threadId: int
    parentId: int | None = None


class CommentUpdate(BaseModel):
    content: str = Field(min_length=1, max_length=10000)


class CommentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    content: str
    userId: int
    threadId: int
    parentId: int | None = None
    username: str | None = None
    authorPic: str = ""
    likeCount: int = 0
    createdAt: datetime | None = None
    updatedAt: datetime | None = None
