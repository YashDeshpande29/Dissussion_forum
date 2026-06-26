from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.like import Like
from app.models.thread import Thread
from app.models.comment import Comment
from app.dependencies import get_current_user
from app.services.auth_client import AuthClient
from app.services.events import publish_event

router = APIRouter()


@router.post("/thread/{thread_id}")
async def toggle_thread_like(
    thread_id: int,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Verify thread exists — local query
    thread = db.query(Thread).filter(Thread.id == thread_id).first()
    if not thread:
        raise HTTPException(status_code=404, detail="Thread not found")

    existing = db.query(Like).filter(
        Like.userId == payload["id"], Like.threadId == thread_id
    ).first()

    if existing:
        db.delete(existing)
        db.commit()
        action = "unliked"
    else:
        like = Like(userId=payload["id"], threadId=thread_id)
        db.add(like)
        db.commit()
        action = "liked"

    count = db.query(Like).filter(Like.threadId == thread_id).count()
    liked_by = [lk.userId for lk in db.query(Like).filter(Like.threadId == thread_id).all()]

    liker_user = await AuthClient.get_user(payload["id"])
    liker_name = liker_user.get("username", "Someone") if liker_user else "Someone"

    await publish_event("like.thread.toggled", {
        "userId": payload["id"],
        "username": liker_name,
        "threadId": thread_id,
        "threadAuthorId": thread.userId,
        "threadTitle": thread.title,
        "action": action,
        "likeCount": count,
        "likedByUserIds": liked_by,
    })

    return {"action": action, "likeCount": count, "likedByUserIds": liked_by}


@router.post("/comment/{comment_id}")
async def toggle_comment_like(
    comment_id: int,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Verify comment exists — local query
    comment = db.query(Comment).filter(Comment.id == comment_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")

    existing = db.query(Like).filter(
        Like.userId == payload["id"], Like.commentId == comment_id
    ).first()

    if existing:
        db.delete(existing)
        db.commit()
        action = "unliked"
    else:
        like = Like(userId=payload["id"], commentId=comment_id)
        db.add(like)
        db.commit()
        action = "liked"

    count = db.query(Like).filter(Like.commentId == comment_id).count()
    liked_by = [lk.userId for lk in db.query(Like.userId).filter(Like.commentId == comment_id).all()]

    liker_user = await AuthClient.get_user(payload["id"])
    liker_name = liker_user.get("username", "Someone") if liker_user else "Someone"

    await publish_event("like.comment.toggled", {
        "userId": payload["id"],
        "username": liker_name,
        "commentId": comment_id,
        "commentAuthorId": comment.userId,
        "threadId": comment.threadId,
        "action": action,
        "likeCount": count,
        "likedByUserIds": liked_by,
    })

    return {"action": action, "likeCount": count, "likedByUserIds": liked_by}


@router.get("/thread/{thread_id}/info")
def get_thread_like_info(thread_id: int, db: Session = Depends(get_db)):
    count = db.query(Like).filter(Like.threadId == thread_id).count()
    liked_by = [lk.userId for lk in db.query(Like).filter(Like.threadId == thread_id).all()]
    return {"likeCount": count, "likedByUserIds": liked_by}


@router.get("/comment/{comment_id}/info")
def get_comment_like_info(comment_id: int, db: Session = Depends(get_db)):
    count = db.query(Like).filter(Like.commentId == comment_id).count()
    return {"likeCount": count}


@router.get("/thread/{thread_id}/users")
async def get_thread_like_users(thread_id: int, db: Session = Depends(get_db)):
    likes = db.query(Like).filter(Like.threadId == thread_id).all()
    user_ids = [lk.userId for lk in likes]
    if not user_ids:
        return []

    users = await AuthClient.get_users_batch(user_ids)
    return [
        {"id": uid, "username": users.get(uid, {}).get("username", "Unknown"), "profilePic": users.get(uid, {}).get("profilePic", "")}
        for uid in user_ids
    ]
