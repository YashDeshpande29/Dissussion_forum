from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.schemas.user import (
    UserRegister, UserLogin, PasswordReset,
    UserUpdate, RoleUpdate, UserResponse,
)
from app.dependencies import get_current_user
from app.services.auth import (
    register_user, login_user, reset_password,
    get_user_by_id, get_users_by_ids, search_users,
    get_user_by_username_exact,
    update_user, delete_user, update_role,
    get_all_users, get_stats,
)

router = APIRouter()


@router.post("/register")
def register(data: UserRegister, db: Session = Depends(get_db)):
    result = register_user(data, db)
    if "error" in result:
        raise HTTPException(status_code=result["status"], detail=result["error"])
    return result["data"]


@router.post("/login")
def login(data: UserLogin, db: Session = Depends(get_db)):
    result = login_user(data, db)
    if "error" in result:
        raise HTTPException(status_code=result["status"], detail=result["error"])
    return result["data"]


@router.post("/password-reset")
def password_reset_route(
    data: PasswordReset,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = reset_password(data, payload["id"], db)
    if "error" in result:
        raise HTTPException(status_code=result["status"], detail=result["error"])
    return result["data"]


@router.get("/me")
def get_me(payload: dict = Depends(get_current_user), db: Session = Depends(get_db)):
    user = get_user_by_id(payload["id"], db)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return UserResponse.model_validate(user).model_dump()


@router.get("/logout")
def logout():
    return {"message": "Logged out successfully"}


@router.get("/user/{user_id}")
def get_user(user_id: int, db: Session = Depends(get_db)):
    user = get_user_by_id(user_id, db)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return UserResponse.model_validate(user).model_dump()


@router.get("/batch")
def get_users_batch(ids: str = "", db: Session = Depends(get_db)):
    """Internal endpoint: fetch multiple users by comma-separated IDs."""
    if not ids:
        return []
    try:
        user_ids = [int(x.strip()) for x in ids.split(",") if x.strip()]
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid ID format")

    users = get_users_by_ids(user_ids, db)
    return [UserResponse.model_validate(u).model_dump() for u in users]


@router.put("/user/{user_id}")
def update_user_route(
    user_id: int,
    data: UserUpdate,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload["id"] != user_id and payload.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")

    user = update_user(user_id, data, db)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return UserResponse.model_validate(user).model_dump()


@router.delete("/user/{user_id}")
def delete_user_route(
    user_id: int,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload["id"] != user_id and payload.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")

    if not delete_user(user_id, db):
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "User deleted successfully"}


@router.get("/all")
def get_all_users_route(
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.get("role") not in ("admin", "moderator"):
        raise HTTPException(status_code=403, detail="Not authorized")

    users = get_all_users(db)
    return [UserResponse.model_validate(u).model_dump() for u in users]


@router.put("/role/{user_id}")
def update_role_route(
    user_id: int,
    data: RoleUpdate,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins can change roles")

    user = update_role(user_id, data, db)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return UserResponse.model_validate(user).model_dump()


@router.get("/search/{query}")
def search_users_route(query: str, db: Session = Depends(get_db)):
    users = search_users(query, db)
    return [UserResponse.model_validate(u).model_dump() for u in users]


@router.get("/by-username/{username}")
def get_user_by_username_route(username: str, db: Session = Depends(get_db)):
    """Exact username lookup (case-insensitive). Used by community service for @mentions."""
    user = get_user_by_username_exact(username, db)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return UserResponse.model_validate(user).model_dump()


@router.get("/stats")
async def get_stats_route(
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.get("role") not in ("admin", "moderator"):
        raise HTTPException(status_code=403, detail="Not authorized")
    return await get_stats(db)
