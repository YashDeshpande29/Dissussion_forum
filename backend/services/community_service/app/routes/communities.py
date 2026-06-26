from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func as sqlfunc
from app.database import get_db
from app.models.community import Community, CommunityMember
from app.schemas.community import CommunityCreate, CommunityUpdate, MemberRoleUpdate
from app.dependencies import get_current_user, get_optional_user
from app.services.auth_client import AuthClient

router = APIRouter()


def _get_member(db: Session, user_id: int, community_id: int) -> CommunityMember | None:
    return db.query(CommunityMember).filter(
        CommunityMember.userId == user_id,
        CommunityMember.communityId == community_id,
    ).first()


def _community_to_dict(community: Community, creator_data: dict | None = None) -> dict:
    return {
        "id": community.id,
        "name": community.name,
        "displayName": community.displayName,
        "description": community.description,
        "avatar": community.avatar,
        "banner": community.banner,
        "rules": community.rules,
        "creatorId": community.creatorId,
        "creatorName": creator_data.get("username") if creator_data else None,
        "memberCount": len(community.members) if community.members else 0,
        "threadCount": 0,
        "createdAt": community.createdAt.isoformat() if community.createdAt else None,
        "updatedAt": community.updatedAt.isoformat() if community.updatedAt else None,
    }


@router.post("/create")
async def create_community(
    data: CommunityCreate,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.query(Community).filter(Community.name == data.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Community name already taken")

    community = Community(
        name=data.name,
        displayName=data.displayName,
        description=data.description,
        avatar=data.avatar,
        banner=data.banner,
        rules=data.rules,
        creatorId=payload["id"],
    )
    db.add(community)
    db.flush()

    membership = CommunityMember(
        userId=payload["id"],
        communityId=community.id,
        role="creator",
    )
    db.add(membership)
    db.commit()
    db.refresh(community)

    creator = await AuthClient.get_user(payload["id"])
    return _community_to_dict(community, creator)


@router.get("/all")
async def get_all_communities(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db),
):
    offset = (page - 1) * limit
    total = db.query(sqlfunc.count(Community.id)).scalar()

    communities = (
        db.query(Community)
        .options(joinedload(Community.members))
        .order_by(Community.createdAt.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    seen = set()
    unique = []
    for c in communities:
        if c.id not in seen:
            seen.add(c.id)
            unique.append(c)

    creator_ids = [c.creatorId for c in unique if c.creatorId]
    creators = await AuthClient.get_users_batch(creator_ids)

    return {
        "communities": [_community_to_dict(c, creators.get(c.creatorId)) for c in unique],
        "total": total,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit),
    }


@router.get("/my")
async def get_my_communities(
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    memberships = (
        db.query(CommunityMember)
        .options(joinedload(CommunityMember.community).joinedload(Community.members))
        .filter(CommunityMember.userId == payload["id"])
        .all()
    )

    creator_ids = [m.community.creatorId for m in memberships if m.community.creatorId]
    creators = await AuthClient.get_users_batch(creator_ids)

    results = []
    for m in memberships:
        c = m.community
        d = _community_to_dict(c, creators.get(c.creatorId))
        d["myRole"] = m.role
        results.append(d)
    return results


@router.get("/community/{community_id}")
async def get_community(
    community_id: int,
    payload: dict | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    community = (
        db.query(Community)
        .options(joinedload(Community.members))
        .filter(Community.id == community_id)
        .first()
    )
    if not community:
        raise HTTPException(status_code=404, detail="Community not found")

    creator = await AuthClient.get_user(community.creatorId) if community.creatorId else None
    result = _community_to_dict(community, creator)

    if payload:
        member = _get_member(db, payload["id"], community_id)
        result["isMember"] = member is not None
        result["myRole"] = member.role if member else None
    else:
        result["isMember"] = False
        result["myRole"] = None

    mod_user_ids = [m.userId for m in community.members if m.role in ("creator", "moderator")]
    mod_users = await AuthClient.get_users_batch(mod_user_ids)
    result["moderators"] = [
        {
            "id": m.userId,
            "username": mod_users.get(m.userId, {}).get("username", "Unknown"),
            "profilePic": mod_users.get(m.userId, {}).get("profilePic", ""),
            "role": m.role,
        }
        for m in community.members
        if m.role in ("creator", "moderator")
    ]
    return result


@router.get("/by-name/{name}")
async def get_community_by_name(
    name: str,
    payload: dict | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    community = (
        db.query(Community)
        .options(joinedload(Community.members))
        .filter(Community.name == name.lower())
        .first()
    )
    if not community:
        raise HTTPException(status_code=404, detail="Community not found")

    creator = await AuthClient.get_user(community.creatorId) if community.creatorId else None
    result = _community_to_dict(community, creator)

    if payload:
        member = _get_member(db, payload["id"], community.id)
        result["isMember"] = member is not None
        result["myRole"] = member.role if member else None
    else:
        result["isMember"] = False
        result["myRole"] = None

    mod_user_ids = [m.userId for m in community.members if m.role in ("creator", "moderator")]
    mod_users = await AuthClient.get_users_batch(mod_user_ids)
    result["moderators"] = [
        {
            "id": m.userId,
            "username": mod_users.get(m.userId, {}).get("username", "Unknown"),
            "profilePic": mod_users.get(m.userId, {}).get("profilePic", ""),
            "role": m.role,
        }
        for m in community.members
        if m.role in ("creator", "moderator")
    ]
    return result


@router.put("/community/{community_id}")
async def update_community(
    community_id: int,
    data: CommunityUpdate,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    community = (
        db.query(Community)
        .options(joinedload(Community.members))
        .filter(Community.id == community_id)
        .first()
    )
    if not community:
        raise HTTPException(status_code=404, detail="Community not found")

    member = _get_member(db, payload["id"], community_id)
    if (not member or member.role not in ("creator", "moderator")) and payload.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")

    if data.displayName is not None:
        community.displayName = data.displayName
    if data.description is not None:
        community.description = data.description
    if data.avatar is not None:
        community.avatar = data.avatar
    if data.banner is not None:
        community.banner = data.banner
    if data.rules is not None:
        community.rules = data.rules

    db.commit()
    db.refresh(community)

    creator = await AuthClient.get_user(community.creatorId) if community.creatorId else None
    return _community_to_dict(community, creator)


@router.delete("/community/{community_id}")
def delete_community(
    community_id: int,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    community = db.query(Community).filter(Community.id == community_id).first()
    if not community:
        raise HTTPException(status_code=404, detail="Community not found")
    if community.creatorId != payload["id"] and payload.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only the creator or site admin can delete a community")
    db.delete(community)
    db.commit()
    return {"message": "Community deleted"}


@router.post("/community/{community_id}/join")
def join_community(
    community_id: int,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    community = (
        db.query(Community)
        .options(joinedload(Community.members))
        .filter(Community.id == community_id)
        .first()
    )
    if not community:
        raise HTTPException(status_code=404, detail="Community not found")
    existing = _get_member(db, payload["id"], community_id)
    if existing:
        raise HTTPException(status_code=400, detail="Already a member")
    membership = CommunityMember(userId=payload["id"], communityId=community_id, role="member")
    db.add(membership)
    db.commit()
    db.refresh(community)
    return {"message": "Joined community", "memberCount": len(community.members)}


@router.post("/community/{community_id}/leave")
def leave_community(
    community_id: int,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = _get_member(db, payload["id"], community_id)
    if not member:
        raise HTTPException(status_code=400, detail="Not a member")
    if member.role == "creator":
        raise HTTPException(status_code=400, detail="Creator cannot leave. Transfer ownership or delete the community.")
    db.delete(member)
    db.commit()
    return {"message": "Left community"}


@router.get("/community/{community_id}/members")
async def get_members(community_id: int, db: Session = Depends(get_db)):
    members = (
        db.query(CommunityMember)
        .filter(CommunityMember.communityId == community_id)
        .order_by(CommunityMember.joinedAt.asc())
        .all()
    )
    user_ids = [m.userId for m in members]
    users = await AuthClient.get_users_batch(user_ids)
    return [
        {
            "id": m.userId,
            "username": users.get(m.userId, {}).get("username", "Unknown"),
            "profilePic": users.get(m.userId, {}).get("profilePic", ""),
            "role": m.role,
            "joinedAt": m.joinedAt.isoformat() if m.joinedAt else None,
        }
        for m in members
    ]


@router.get("/community/{community_id}/is-member/{user_id}")
def check_membership(community_id: int, user_id: int, db: Session = Depends(get_db)):
    member = _get_member(db, user_id, community_id)
    return {"isMember": member is not None, "role": member.role if member else None}


@router.put("/community/{community_id}/members/{user_id}")
def update_member_role(
    community_id: int, user_id: int,
    data: MemberRoleUpdate,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    actor = _get_member(db, payload["id"], community_id)
    if (not actor or actor.role != "creator") and payload.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only the community creator can change roles")
    target = _get_member(db, user_id, community_id)
    if not target:
        raise HTTPException(status_code=404, detail="User is not a member")
    if target.role == "creator":
        raise HTTPException(status_code=400, detail="Cannot change creator role")
    target.role = data.role
    db.commit()
    return {"message": f"Role updated to {data.role}"}


@router.post("/community/{community_id}/kick/{user_id}")
def kick_member(
    community_id: int, user_id: int,
    payload: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    actor = _get_member(db, payload["id"], community_id)
    if (not actor or actor.role not in ("creator", "moderator")) and payload.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    target = _get_member(db, user_id, community_id)
    if not target:
        raise HTTPException(status_code=404, detail="User is not a member")
    if target.role == "creator":
        raise HTTPException(status_code=400, detail="Cannot kick the creator")
    if target.role == "moderator" and actor and actor.role != "creator":
        raise HTTPException(status_code=403, detail="Only the creator can kick moderators")
    db.delete(target)
    db.commit()
    return {"message": "Member removed"}


@router.get("/search")
async def search_communities(q: str = Query(""), db: Session = Depends(get_db)):
    communities = (
        db.query(Community)
        .options(joinedload(Community.members))
        .filter(Community.name.ilike(f"%{q}%") | Community.displayName.ilike(f"%{q}%"))
        .order_by(Community.createdAt.desc())
        .limit(20)
        .all()
    )
    seen = set()
    unique = []
    for c in communities:
        if c.id not in seen:
            seen.add(c.id)
            unique.append(c)
    creator_ids = [c.creatorId for c in unique if c.creatorId]
    creators = await AuthClient.get_users_batch(creator_ids)
    return [_community_to_dict(c, creators.get(c.creatorId)) for c in unique]
