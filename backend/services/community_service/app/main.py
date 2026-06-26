from fastapi import FastAPI
from sqlalchemy import text

from app.routes.communities import router as communities_router
from app.routes.threads import router as threads_router
from app.routes.comments import router as comments_router
from app.routes.likes import router as likes_router
from app.database import Base, engine

# Import all models so Base.metadata knows about them
from app.models.community import Community, CommunityMember  # noqa: F401
from app.models.thread import Thread  # noqa: F401
from app.models.comment import Comment  # noqa: F401
from app.models.like import Like  # noqa: F401

Base.metadata.create_all(bind=engine)

# Fix: ensure photo column is TEXT type (for existing databases)
# if engine.dialect.name == "postgresql":
#     with engine.begin() as conn:
#         conn.execute(
#             text("ALTER TABLE threads ALTER COLUMN photo TYPE TEXT USING photo::TEXT")
#         )

app = FastAPI(title="BlogIT Community Service", version="3.0.0")

app.include_router(communities_router, prefix="/api/communities", tags=["Communities"])
app.include_router(threads_router, prefix="/api/threads", tags=["Threads"])
app.include_router(comments_router, prefix="/api/comments", tags=["Comments"])
app.include_router(likes_router, prefix="/api/likes", tags=["Likes"])


@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "community_service"}
