"""REST endpoints for managing notifications."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.notification import Notification
from app.schemas.notification import NotificationResponse, UnreadCountResponse
from app.services.auth_client import AuthClient

router = APIRouter()


async def _enrich(notifications: list[Notification]) -> list[dict]:
    """Add fromUsername to each notification by batch-fetching from auth service."""
    from_ids = list({n.fromUserId for n in notifications if n.fromUserId})
    user_map = await AuthClient.get_users_batch(from_ids) if from_ids else {}

    result = []
    for n in notifications:
        data = {
            "id": n.id,
            "userId": n.userId,
            "fromUserId": n.fromUserId,
            "fromUsername": user_map.get(n.fromUserId, {}).get("username") if n.fromUserId else None,
            "type": n.type,
            "message": n.message,
            "read": n.read,
            "threadId": n.threadId,
            "commentId": n.commentId,
            "communityId": n.communityId,
            "createdAt": n.createdAt,
        }
        result.append(data)
    return result



@router.get("/all", response_model=list[NotificationResponse])
async def get_all_notifications(
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    """Get all notifications for the current user (newest first)."""
    notifications = (
        db.query(Notification)
        .filter(Notification.userId == current_user["id"])
        .order_by(desc(Notification.createdAt))
        .offset(skip)
        .limit(limit)
        .all()
    )
    return await _enrich(notifications)


@router.get("/unread", response_model=list[NotificationResponse])
async def get_unread_notifications(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    """Get only unread notifications for the current user."""
    notifications = (
        db.query(Notification)
        .filter(Notification.userId == current_user["id"], Notification.read.is_(False))
        .order_by(desc(Notification.createdAt))
        .all()
    )
    return await _enrich(notifications)


@router.get("/unread-count", response_model=UnreadCountResponse)
async def get_unread_count(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    """Get the number of unread notifications."""
    count = (
        db.query(Notification)
        .filter(Notification.userId == current_user["id"], Notification.read.is_(False))
        .count()
    )
    return {"count": count}


@router.put("/{notification_id}/read")
async def mark_as_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    """Mark a single notification as read."""
    notif = (
        db.query(Notification)
        .filter(
            Notification.id == notification_id,
            Notification.userId == current_user["id"],
        )
        .first()
    )
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")

    notif.read = True
    db.commit()
    return {"message": "Notification marked as read"}


@router.put("/read-all")
async def mark_all_as_read(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    """Mark all notifications for the current user as read."""
    db.query(Notification).filter(
        Notification.userId == current_user["id"],
        Notification.read.is_(False),
    ).update({"read": True})
    db.commit()
    return {"message": "All notifications marked as read"}


@router.delete("/{notification_id}")
async def delete_notification(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    """Delete a single notification."""
    notif = (
        db.query(Notification)
        .filter(
            Notification.id == notification_id,
            Notification.userId == current_user["id"],
        )
        .first()
    )
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")

    db.delete(notif)
    db.commit()
    return {"message": "Notification deleted"}


@router.delete("/clear-all")
async def clear_all_notifications(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    """Delete ALL notifications for the current user."""
    db.query(Notification).filter(
        Notification.userId == current_user["id"],
    ).delete()
    db.commit()
    return {"message": "All notifications cleared"}
