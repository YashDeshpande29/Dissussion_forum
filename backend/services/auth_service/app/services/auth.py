"""Business logic for user authentication and management."""
import httpx
from sqlalchemy.orm import Session
from sqlalchemy import func as sqlfunc

from app.models.user import User
from app.schemas.user import UserRegister, UserLogin, PasswordReset, UserUpdate, RoleUpdate, UserResponse
from app.dependencies import hash_password, verify_password, create_access_token
from app.config import settings


def register_user(data: UserRegister, db: Session) -> dict:
    existing = db.query(User).filter(
        (User.email == data.email) | (User.username == data.username)
    ).first()
    if existing:
        return {"error": "Username or email already taken", "status": 400}

    user = User(
        username=data.username,
        email=data.email,
        password=hash_password(data.password),
        profilePic=data.profilePic,
        role="member",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"data": UserResponse.model_validate(user).model_dump()}


def login_user(data: UserLogin, db: Session) -> dict:
    user = db.query(User).filter(User.email == data.email).first()
    if not user or not verify_password(data.password, user.password):
        return {"error": "Invalid credentials", "status": 401}

    token = create_access_token({"id": user.id, "role": user.role})
    result = UserResponse.model_validate(user).model_dump()
    result["token"] = token
    return {"data": result}


def reset_password(data: PasswordReset, user_id: int, db: Session) -> dict:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        return {"error": "User not found", "status": 404}
    if not verify_password(data.currentPassword, user.password):
        return {"error": "Current password is incorrect", "status": 400}

    user.password = hash_password(data.newPassword)
    db.commit()
    return {"data": {"message": "Password updated successfully"}}


def get_user_by_id(user_id: int, db: Session) -> User | None:
    return db.query(User).filter(User.id == user_id).first()


def get_users_by_ids(user_ids: list[int], db: Session) -> list[User]:
    return db.query(User).filter(User.id.in_(user_ids)).all()


def search_users(query: str, db: Session) -> list[User]:
    return db.query(User).filter(User.username.ilike(f"%{query}%")).all()


def get_user_by_username_exact(username: str, db: Session) -> User | None:
    """Case-insensitive exact match (for @mentions)."""
    if not username or not username.strip():
        return None
    key = username.strip().lower()
    return (
        db.query(User)
        .filter(sqlfunc.lower(User.username) == key)
        .first()
    )


def update_user(user_id: int, data: UserUpdate, db: Session) -> User | None:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        return None

    if data.username is not None:
        user.username = data.username
    if data.bio is not None:
        user.bio = data.bio
    if data.profilePic is not None:
        user.profilePic = data.profilePic

    db.commit()
    db.refresh(user)
    return user


def delete_user(user_id: int, db: Session) -> bool:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        return False
    db.delete(user)
    db.commit()
    return True


def update_role(user_id: int, data: RoleUpdate, db: Session) -> User | None:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        return None
    user.role = data.role
    db.commit()
    db.refresh(user)
    return user


def get_all_users(db: Session) -> list[User]:
    return db.query(User).order_by(User.createdAt.desc()).all()


async def get_stats(db: Session) -> dict:
    total_users = db.query(sqlfunc.count(User.id)).scalar()

    total_threads = 0
    total_comments = 0
    async with httpx.AsyncClient(timeout=5.0) as client:
        try:
            resp = await client.get(f"{settings.COMMUNITY_SERVICE_URL}/api/threads/count")
            if resp.status_code == 200:
                total_threads = resp.json().get("count", 0)
        except httpx.RequestError:
            pass
        try:
            resp = await client.get(f"{settings.COMMUNITY_SERVICE_URL}/api/comments/count")
            if resp.status_code == 200:
                total_comments = resp.json().get("count", 0)
        except httpx.RequestError:
            pass

    return {
        "totalUsers": total_users,
        "totalThreads": total_threads,
        "totalComments": total_comments,
    }
