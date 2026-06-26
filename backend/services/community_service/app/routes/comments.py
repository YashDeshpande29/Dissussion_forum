from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func as sqlfunc
from app.database import get_db
from app.models.comment import Comment
from app.models.thread import Thread
from app.models.community import CommunityMember
from app.models.like import Like
from app.schemas.comment import CommentCreate, CommentUpdate, CommentResponse
from app.dependencies import get_current_user
from app.services.auth_client import AuthClient
from app.services.events import publish_event

router = APIRouter()


async def _enrich_comment(comment: Comment, db: Session, users: dict = None) -> dict:
    """Enrich a comment with user data and local like count."""
    user_data = (users or {}).get(comment.userId)
    if not user_data:
        user_data = await AuthClient.get_user(comment.userId) or {}

    like_count = db.query(sqlfunc.count(Like.id)).filter(Like.commentId == comment.id).scalar()

    return CommentResponse(
        id=comment.id,
        content=comment.content,
        userId=comment.userId,
        threadId=comment.threadId,
        parentId=comment.parentId,
        username=user_data.get("username"),
        authorPic=user_data.get("profilePic", ""),
        likeCount=like_count,
        createdAt=comment.createdAt,
        updatedAt=comment.updatedAt,
    ).model_dump()


@router.post("/create")
async def create_comment(
    data: CommentCreate,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Verify thread exists — local query
    thread = db.query(Thread).filter(Thread.id == data.threadId).first()
    if not thread:
        raise HTTPException(status_code=404, detail="Thread not found")

    parent = None
    if data.parentId:
        parent = db.query(Comment).filter(Comment.id == data.parentId).first()
        if not parent:
            raise HTTPException(status_code=404, detail="Parent comment not found")

    comment = Comment(
        content=data.content,
        userId=payload["id"],
        threadId=data.threadId,
        parentId=data.parentId,
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)

    comment_data = await _enrich_comment(comment, db)

    commenter_user = await AuthClient.get_user(payload["id"])
    commenter_name = commenter_user.get("username", "Someone") if commenter_user else "Someone"

    mention_usernames = Comment.extract_mentions(data.content)
    mention_user_ids: list[int] = []
    seen_mentions: set[int] = set()
    for uname in mention_usernames:
        u = await AuthClient.get_user_by_username(uname)
        if u and u["id"] not in seen_mentions:
            seen_mentions.add(u["id"])
            mention_user_ids.append(u["id"])

    member_ids = [
        m.userId
        for m in db.query(CommunityMember.userId)
        .filter(CommunityMember.communityId == thread.communityId)
        .all()
    ]

    # Do not put ORM/Pydantic payloads (e.g. datetimes) on this dict — publish_event uses json.dumps.
    await publish_event("comment.created", {
        "commentId": comment.id,
        "userId": payload["id"],
        "username": commenter_name,
        "threadId": data.threadId,
        "parentId": data.parentId,
        "content": data.content,
        "threadTitle": thread.title,
        "threadAuthorId": thread.userId,
        "parentCommentAuthorId": parent.userId if parent else None,
        "communityId": thread.communityId,
        "mentions": mention_user_ids,
        "memberIds": member_ids,
        "commentPayload": comment_data,
    })

    return comment_data


@router.get("/thread/{thread_id}")
async def get_thread_comments(thread_id: int, db: Session = Depends(get_db)):
    comments = (
        db.query(Comment)
        .filter(Comment.threadId == thread_id)
        .order_by(Comment.createdAt.asc())
        .all()
    )
    user_ids = list(set(c.userId for c in comments))
    users = await AuthClient.get_users_batch(user_ids)

    results = []
    for c in comments:
        data = await _enrich_comment(c, db, users)
        results.append(data)
    return results


@router.get("/thread/{thread_id}/count")
def get_thread_comment_count(thread_id: int, db: Session = Depends(get_db)):
    count = db.query(sqlfunc.count(Comment.id)).filter(Comment.threadId == thread_id).scalar()
    return {"count": count}


@router.get("/count")
def get_total_comment_count(db: Session = Depends(get_db)):
    count = db.query(sqlfunc.count(Comment.id)).scalar()
    return {"count": count}


@router.get("/internal/{comment_id}")
def get_comment_internal(comment_id: int, db: Session = Depends(get_db)):
    comment = db.query(Comment).filter(Comment.id == comment_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")
    return {
        "id": comment.id,
        "content": comment.content,
        "userId": comment.userId,
        "threadId": comment.threadId,
        "parentId": comment.parentId,
    }


@router.put("/comment/{comment_id}")
async def update_comment(
    comment_id: int,
    data: CommentUpdate,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    comment = db.query(Comment).filter(Comment.id == comment_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")
    if comment.userId != payload["id"] and payload.get("role") not in ("admin", "moderator"):
        raise HTTPException(status_code=403, detail="Not authorized")

    comment.content = data.content
    db.commit()
    db.refresh(comment)
    return await _enrich_comment(comment, db)


@router.delete("/comment/{comment_id}")
async def delete_comment(
    comment_id: int,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    comment = db.query(Comment).filter(Comment.id == comment_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")
    if comment.userId != payload["id"] and payload.get("role") not in ("admin", "moderator"):
        raise HTTPException(status_code=403, detail="Not authorized")

    thread_row = db.query(Thread).filter(Thread.id == comment.threadId).first()
    member_ids = []
    if thread_row:
        member_ids = [
            m.userId
            for m in db.query(CommunityMember.userId)
            .filter(CommunityMember.communityId == thread_row.communityId)
            .all()
        ]

    thread_id = comment.threadId
    comment_author_id = comment.userId
    db.delete(comment)
    db.commit()
    await publish_event("comment.deleted", {
        "commentId": comment_id,
        "threadId": thread_id,
        "userId": comment_author_id,
        "deletedBy": payload["id"],
        "communityId": thread_row.communityId if thread_row else None,
        "memberIds": member_ids,
    })
    return {"message": "Comment deleted"}
