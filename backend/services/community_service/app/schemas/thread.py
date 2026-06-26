from datetime import datetime
from pydantic import BaseModel, Field, field_validator, ConfigDict


class ThreadCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=300)
    content: str = Field(default="", max_length=40000)
    photo: str | None = Field(default=None, max_length=4096)
    tags: list[str] = Field(default_factory=list, max_length=10)
    communityId: int

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, v: list[str]) -> list[str]:
        return [tag.strip().lower() for tag in v if tag.strip()]


class ThreadUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str | None = Field(default=None, min_length=1, max_length=300)
    content: str | None = Field(default=None, max_length=40000)
    photo: str | None = Field(default=None, max_length=4096)
    tags: list[str] | None = None

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return v
        return [tag.strip().lower() for tag in v if tag.strip()]


class ThreadResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    content: str
    photo: str | None = Field(default=None, max_length=4096)
    tags: list[str] = []
    userId: int
    communityId: int
    username: str | None = None
    authorPic: str = ""
    communityName: str | None = None
    communityDisplayName: str | None = None
    communityAvatar: str = ""
    likeCount: int = 0
    commentCount: int = 0
    likedByUserIds: list[int] = []
    createdAt: datetime | None = None
    updatedAt: datetime | None = None
