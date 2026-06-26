from datetime import datetime
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class UserRegister(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    username: str = Field(min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_]+$")
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    profilePic: str = ""

    @field_validator("username")
    @classmethod
    def username_no_spaces(cls, v: str) -> str:
        if " " in v:
            raise ValueError("Username must not contain spaces")
        return v.lower()


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)


class PasswordReset(BaseModel):
    currentPassword: str = Field(min_length=6)
    newPassword: str = Field(min_length=6, max_length=128)


class UserUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    username: str | None = Field(default=None, min_length=3, max_length=30)
    bio: str | None = Field(default=None, max_length=500)
    profilePic: str | None = None


class RoleUpdate(BaseModel):
    role: str = Field(pattern=r"^(admin|moderator|member)$")


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    role: str = "member"
    bio: str | None = None
    profilePic: str | None = None
    createdAt: datetime | None = None
    updatedAt: datetime | None = None
