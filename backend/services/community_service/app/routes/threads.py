from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_, func as sqlfunc
from app.database import get_db
from app.models.thread import Thread
from app.models.community import Community, CommunityMember
from app.models.like import Like
from app.models.comment import Comment
from app.schemas.thread import ThreadCreate, ThreadUpdate, ThreadResponse
from app.dependencies import get_current_user, get_optional_user
from app.services.auth_client import AuthClient
from app.services.events import publish_event

router = APIRouter()


async def _enrich_thread(thread: Thread, db: Session, users: dict = None, communities: dict = None) -> dict:
    """Enrich a thread with user data from auth service and local DB data."""
    user_data = (users or {}).get(thread.userId)
    if not user_data:
        user_data = await AuthClient.get_user(thread.userId) or {}

    # Community data is local now — direct DB query
    community_data = (communities or {}).get(thread.communityId)
    if not community_data:
        c = db.query(Community).filter(Community.id == thread.communityId).first()
        if c:
            community_data = {"name": c.name, "displayName": c.displayName, "avatar": c.avatar}
        else:
            community_data = {}

    # Like and comment counts — local DB queries (no HTTP!)
    like_count = db.query(sqlfunc.count(Like.id)).filter(Like.threadId == thread.id).scalar()
    liked_by = [lk.userId for lk in db.query(Like.userId).filter(Like.threadId == thread.id).all()]
    comment_count = db.query(sqlfunc.count(Comment.id)).filter(Comment.threadId == thread.id).scalar()

    return ThreadResponse(
        id=thread.id,
        title=thread.title,
        content=thread.content,
        photo=thread.photo,
        tags=thread.tags or [],
        userId=thread.userId,
        communityId=thread.communityId,
        username=user_data.get("username"),
        authorPic=user_data.get("profilePic", ""),
        communityName=community_data.get("name"),
        communityDisplayName=community_data.get("displayName"),
        communityAvatar=community_data.get("avatar", ""),
        likeCount=like_count,
        commentCount=comment_count,
        likedByUserIds=liked_by,
        createdAt=thread.createdAt,
        updatedAt=thread.updatedAt,
    ).model_dump()


async def _enrich_threads_batch(threads: list[Thread], db: Session) -> list[dict]:
    """Batch-enrich multiple threads."""
    user_ids = list(set(t.userId for t in threads))
    users = await AuthClient.get_users_batch(user_ids)

    community_ids = list(set(t.communityId for t in threads))
    community_rows = db.query(Community).filter(Community.id.in_(community_ids)).all()
    communities = {c.id: {"name": c.name, "displayName": c.displayName, "avatar": c.avatar} for c in community_rows}

    results = []
    for t in threads:
        data = await _enrich_thread(t, db, users, communities)
        results.append(data)
    return results


@router.post("/create")
async def create_thread(
    data: ThreadCreate,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Membership check is local now
    member = db.query(CommunityMember).filter(
        CommunityMember.userId == payload["id"],
        CommunityMember.communityId == data.communityId,
    ).first()
    if not member:
        raise HTTPException(status_code=403, detail="You must join this community to post")

    thread = Thread(
        title=data.title,
        content=data.content,
        photo=data.photo,
        tags=data.tags,
        userId=payload["id"],
        communityId=data.communityId,
    )
    db.add(thread)
    db.commit()
    db.refresh(thread)

    thread_data = await _enrich_thread(thread, db)

    community = db.query(Community).filter(Community.id == data.communityId).first()
    member_ids = [
        m.userId for m in
        db.query(CommunityMember.userId)
        .filter(CommunityMember.communityId == data.communityId)
        .all()
    ]
    user_data = await AuthClient.get_user(payload["id"])

    await publish_event("thread.created", {
        "threadId": thread.id,
        "userId": payload["id"],
        "username": user_data.get("username", "Someone") if user_data else "Someone",
        "title": thread.title,
        "communityId": data.communityId,
        "communityName": community.displayName if community else "a community",
        "memberIds": member_ids,
        "threadPayload": thread_data,
    })

    return thread_data


@router.get("/all")
async def get_all_threads(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=50),
    community: int = Query(None),
    feed: str = Query(None),
    payload: dict | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    query = db.query(Thread)

    if community:
        query = query.filter(Thread.communityId == community)
    elif feed == "joined" and payload:
        # Direct local query — no HTTP call needed
        joined_ids = [
            m.communityId for m in
            db.query(CommunityMember.communityId)
            .filter(CommunityMember.userId == payload["id"])
            .all()
        ]
        if joined_ids:
            query = query.filter(Thread.communityId.in_(joined_ids))
        else:
            return {"threads": [], "total": 0, "page": 1, "pages": 1}

    offset = (page - 1) * limit
    total = query.with_entities(sqlfunc.count(Thread.id)).scalar()
    threads = query.order_by(Thread.createdAt.desc()).offset(offset).limit(limit).all()

    seen = set()
    unique = []
    for t in threads:
        if t.id not in seen:
            seen.add(t.id)
            unique.append(t)

    enriched = await _enrich_threads_batch(unique, db)
    return {
        "threads": enriched,
        "total": total,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit),
    }


@router.get("/count")
def get_thread_count(db: Session = Depends(get_db)):
    """Internal endpoint for stats aggregation."""
    count = db.query(sqlfunc.count(Thread.id)).scalar()
    return {"count": count}


@router.get("/thread/{thread_id}")
async def get_thread(thread_id: int, db: Session = Depends(get_db)):
    thread = db.query(Thread).filter(Thread.id == thread_id).first()
    if not thread:
        raise HTTPException(status_code=404, detail="Thread not found")
    return await _enrich_thread(thread, db)


@router.get("/internal/{thread_id}")
def get_thread_internal(thread_id: int, db: Session = Depends(get_db)):
    """Internal endpoint returning raw thread data."""
    thread = db.query(Thread).filter(Thread.id == thread_id).first()
    if not thread:
        raise HTTPException(status_code=404, detail="Thread not found")
    return {
        "id": thread.id,
        "title": thread.title,
        "content": thread.content,
        "userId": thread.userId,
        "communityId": thread.communityId,
    }


@router.put("/thread/{thread_id}")
async def update_thread(
    thread_id: int,
    data: ThreadUpdate,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    thread = db.query(Thread).filter(Thread.id == thread_id).first()
    if not thread:
        raise HTTPException(status_code=404, detail="Thread not found")

    if thread.userId != payload["id"] and payload.get("role") not in ("admin", "moderator"):
        member = db.query(CommunityMember).filter(
            CommunityMember.userId == payload["id"],
            CommunityMember.communityId == thread.communityId,
        ).first()
        if not member or member.role not in ("creator", "moderator"):
            raise HTTPException(status_code=403, detail="Not authorized")

    if data.title is not None:
        thread.title = data.title
    if data.content is not None:
        thread.content = data.content
    if data.photo is not None:
        thread.photo = data.photo
    if data.tags is not None:
        thread.tags = data.tags

    db.commit()
    db.refresh(thread)
    return await _enrich_thread(thread, db)


@router.delete("/thread/{thread_id}")
async def delete_thread(
    thread_id: int,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    thread = db.query(Thread).filter(Thread.id == thread_id).first()
    if not thread:
        raise HTTPException(status_code=404, detail="Thread not found")

    if thread.userId != payload["id"] and payload.get("role") not in ("admin", "moderator"):
        member = db.query(CommunityMember).filter(
            CommunityMember.userId == payload["id"],
            CommunityMember.communityId == thread.communityId,
        ).first()
        if not member or member.role not in ("creator", "moderator"):
            raise HTTPException(status_code=403, detail="Not authorized")

    author_id = thread.userId
    title = thread.title
    community_id = thread.communityId
    db.delete(thread)
    db.commit()
    await publish_event("thread.deleted", {
        "threadId": thread_id,
        "userId": author_id,
        "title": title,
        "deletedBy": payload["id"],
        "communityId": community_id,
    })
    return {"message": "Thread deleted"}


@router.get("/search")
async def search_threads(
    q: str = Query(""),
    tag: str = Query(None),
    community: int = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
):
    query = db.query(Thread)

    if q:
        query = query.filter(or_(Thread.title.ilike(f"%{q}%"), Thread.content.ilike(f"%{q}%")))
    if tag:
        query = query.filter(Thread.tags.any(tag))
    if community:
        query = query.filter(Thread.communityId == community)

    total = query.with_entities(sqlfunc.count(Thread.id)).scalar()
    offset = (page - 1) * limit
    threads = query.order_by(Thread.createdAt.desc()).offset(offset).limit(limit).all()

    seen = set()
    unique = []
    for t in threads:
        if t.id not in seen:
            seen.add(t.id)
            unique.append(t)

    enriched = await _enrich_threads_batch(unique, db)
    return {
        "threads": enriched,
        "total": total,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit),
    }


@router.get("/user/{user_id}")
async def get_user_threads(user_id: int, db: Session = Depends(get_db)):
    threads = (
        db.query(Thread)
        .filter(Thread.userId == user_id)
        .order_by(Thread.createdAt.desc())
        .all()
    )
    seen = set()
    unique = []
    for t in threads:
        if t.id not in seen:
            seen.add(t.id)
            unique.append(t)
    return await _enrich_threads_batch(unique, db)
