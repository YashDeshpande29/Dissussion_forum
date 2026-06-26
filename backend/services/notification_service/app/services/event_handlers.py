"""
Event handlers for RabbitMQ messages.
Each handler saves a Notification to DB and pushes it via WebSocket.
"""

from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.notification import Notification
from app.services.realtime_bridge import emit_broadcast, emit_user, emit_users


def _get_db() -> Session:
    return SessionLocal()


async def _push_notification(user_id: int, notification_data: dict):
    """Save a notification to DB and send it via WebSocket."""
    db = _get_db()
    try:
        notif = Notification(
            userId=user_id,
            fromUserId=notification_data.get("fromUserId"),
            type=notification_data["type"],
            message=notification_data["message"],
            threadId=notification_data.get("threadId"),
            commentId=notification_data.get("commentId"),
            communityId=notification_data.get("communityId"),
        )
        db.add(notif)
        db.commit()
        db.refresh(notif)

        await emit_user(user_id, {
            "id": notif.id,
            "type": notif.type,
            "message": notif.message,
            "fromUserId": notif.fromUserId,
            "threadId": notif.threadId,
            "commentId": notif.commentId,
            "communityId": notif.communityId,
            "read": False,
            "createdAt": notif.createdAt.isoformat() if notif.createdAt else None,
        })
    finally:
        db.close()


async def _save_and_push(notification_data: dict, target_user_ids: list[int]):
    """Save and push a notification to multiple users."""
    for uid in target_user_ids:
        await _push_notification(uid, notification_data)


async def handle_thread_created(data: dict):
    """Notify community members when a new thread is posted."""
    author_id = data.get("userId")
    member_ids = data.get("memberIds", [])
    targets = [mid for mid in member_ids if mid != author_id]
    if targets:
        username = data.get("username", "Someone")
        community_name = data.get("communityName", "a community")
        await _save_and_push(
            {
                "type": "thread_created",
                "message": f"{username} posted \"{data.get('title', '')}\" in {community_name}",
                "fromUserId": author_id,
                "threadId": data.get("threadId"),
                "communityId": data.get("communityId"),
            },
            targets,
        )

    tp = data.get("threadPayload")
    if isinstance(tp, dict):
        await emit_broadcast({"type": "new_thread", **tp})


async def handle_thread_deleted(data: dict):
    """Notify the thread author when their thread is deleted by a mod."""
    author_id = data.get("userId")
    deleted_by = data.get("deletedBy")
    if author_id and author_id != deleted_by:
        await _save_and_push(
            {
                "type": "thread_deleted",
                "message": f"Your thread \"{data.get('title', '')}\" was removed",
                "fromUserId": deleted_by,
                "threadId": data.get("threadId"),
                "communityId": data.get("communityId"),
            },
            [author_id],
        )

    await emit_broadcast({
        "type": "thread_deleted",
        "threadId": data.get("threadId"),
        "communityId": data.get("communityId"),
    })


def _as_int(v) -> int | None:
    if v is None:
        return None
    try:
        return int(v)
    except (TypeError, ValueError):
        return None


async def handle_comment_created(data: dict):
    """
    Notify users about a new comment:
    - @mentions get highest priority
    - Reply to a comment notifies the parent author
    - Top-level comment notifies the thread author
    If a user qualifies for multiple notifications, only the highest priority is sent.

    Live ``new_comment`` is broadcast to every connected client (same as ``like_update``);
    the thread page filters by ``threadId``. Using only ``memberIds`` missed viewers who
    can read the thread but are not in ``CommunityMember``, and matched the bug where
    self-replies looked fine locally (API) while replies to others relied on this list.
    Inbox notifications are still persisted after, per user.
    """
    commenter_id = _as_int(data.get("userId"))
    username = data.get("username", "Someone")
    thread_author = _as_int(data.get("threadAuthorId"))
    parent_author = _as_int(data.get("parentCommentAuthorId"))
    parent_id = data.get("parentId")
    if parent_id is not None:
        parent_id = _as_int(parent_id)

    base = {
        "fromUserId": commenter_id,
        "threadId": _as_int(data.get("threadId")),
        "commentId": _as_int(data.get("commentId")),
        "communityId": _as_int(data.get("communityId")),
    }

    cp = data.get("commentPayload")
    if isinstance(cp, dict):
        # type last so comment fields can never override the event kind
        await emit_broadcast({**cp, "type": "new_comment"})

    priority = {"user_mentioned": 3, "comment_reply": 2, "post_reply": 1}
    chosen: dict[int, tuple[int, str, str]] = {}

    def offer(uid: int | None, ntype: str, message: str) -> None:
        if uid is None or commenter_id is None or uid == commenter_id:
            return
        pr = priority[ntype]
        if uid not in chosen or pr > chosen[uid][0]:
            chosen[uid] = (pr, ntype, message)

    for uid in data.get("mentions", []):
        mu = _as_int(uid)
        if mu is not None:
            offer(mu, "user_mentioned", f"{username} mentioned you in a comment")

    if parent_id is not None and parent_author is not None:
        offer(parent_author, "comment_reply", f"{username} replied to your comment")

    if thread_author is not None:
        if parent_id is None:
            offer(thread_author, "post_reply", f"{username} replied to your post")
        else:
            offer(
                thread_author,
                "post_reply",
                f"{username} commented on your thread",
            )

    for uid, (_pr, ntype, message) in chosen.items():
        await _push_notification(uid, {**base, "type": ntype, "message": message})


async def handle_comment_deleted(data: dict):
    """Notify the comment author when their comment is deleted by a mod."""
    commenter_id = data.get("userId")
    deleted_by = data.get("deletedBy")
    if commenter_id and commenter_id != deleted_by:
        await _save_and_push(
            {
                "type": "comment_deleted",
                "message": "Your comment was removed by a moderator",
                "fromUserId": deleted_by,
                "threadId": data.get("threadId"),
                "commentId": data.get("commentId"),
            },
            [commenter_id],
        )

    mids = data.get("memberIds") or []
    try:
        member_ints = [int(m) for m in mids]
    except (TypeError, ValueError):
        member_ints = []
    await emit_users(
        member_ints,
        {
            "type": "comment_deleted",
            "commentId": data.get("commentId"),
            "threadId": data.get("threadId"),
        },
    )


async def handle_like_thread_toggled(data: dict):
    """Broadcast like count update and notify thread author on 'liked'."""
    await emit_broadcast({
        "type": "like_update",
        "threadId": data.get("threadId"),
        "likeCount": data.get("likeCount", 0),
        "likedByUserIds": data.get("likedByUserIds") or [],
    })

    if data.get("action") != "liked":
        return

    liker_id = data.get("userId")
    author_id = data.get("threadAuthorId")
    if not author_id or author_id == liker_id:
        return

    username = data.get("username", "Someone")
    await _save_and_push(
        {
            "type": "like_thread",
            "message": f"{username} liked your thread",
            "fromUserId": liker_id,
            "threadId": data.get("threadId"),
        },
        [author_id],
    )


async def handle_like_comment_toggled(data: dict):
    """Broadcast comment like update and notify comment author on 'liked'."""
    await emit_broadcast({
        "type": "comment_like_update",
        "commentId": data.get("commentId"),
        "threadId": data.get("threadId"),
        "likeCount": data.get("likeCount", 0),
        "likedByUserIds": data.get("likedByUserIds") or [],
    })

    if data.get("action") != "liked":
        return

    liker_id = data.get("userId")
    author_id = data.get("commentAuthorId")
    if not author_id or author_id == liker_id:
        return

    username = data.get("username", "Someone")
    await _save_and_push(
        {
            "type": "like_comment",
            "message": f"{username} liked your comment",
            "fromUserId": liker_id,
            "commentId": data.get("commentId"),
            "threadId": data.get("threadId"),
        },
        [author_id],
    )


# Maps RabbitMQ routing keys to handler functions
EVENT_HANDLERS = {
    "thread.created": handle_thread_created,
    "thread.deleted": handle_thread_deleted,
    "comment.created": handle_comment_created,
    "comment.deleted": handle_comment_deleted,
    "like.thread.toggled": handle_like_thread_toggled,
    "like.comment.toggled": handle_like_comment_toggled,
}
