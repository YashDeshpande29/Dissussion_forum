from pydantic import BaseModel, Field, field_validator, ConfigDict


class CommunityCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_]+$")
    displayName: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=2000)
    rules: str = Field(default="", max_length=5000)
    avatar: str = ""
    banner: str = ""

    @field_validator("name")
    @classmethod
    def name_lowercase(cls, v: str) -> str:
        return v.lower()


class CommunityUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    displayName: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=2000)
    rules: str | None = Field(default=None, max_length=5000)
    avatar: str | None = None
    banner: str | None = None


class MemberRoleUpdate(BaseModel):
    role: str = Field(pattern=r"^(moderator|member)$")
