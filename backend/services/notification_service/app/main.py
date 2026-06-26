"""Notification Service: REST endpoints, WebSocket, and RabbitMQ consumer."""

import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, engine
from app.dependencies import decode_access_token
from app.models import notification as notification_model  # noqa: F401
from app.routes.notifications import router as notifications_router
from app.services.events import start_consuming
from app.services.realtime_bridge import start_subscriber_task, stop_subscriber_task
from app.services.websocket_manager import manager


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)

    # Start RabbitMQ event consumer in background
    task = asyncio.create_task(start_consuming())
    start_subscriber_task()

    yield

    # Cleanup on shutdown
    await stop_subscriber_task()
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass


# ── App ──────────────────────────────────────────────────────

app = FastAPI(
    title="Notification Service",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# REST routes
app.include_router(notifications_router, prefix="/api/notifications", tags=["Notifications"])


# ── WebSocket endpoint ───────────────────────────────────────

@app.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    token: str = Query(...),
):
    """
    WebSocket endpoint for real-time notifications.
    Clients connect with: ws://host:5003/ws?token=<jwt>
    """
    # Authenticate the WebSocket connection
    payload = decode_access_token(token)
    if not payload:
        await websocket.close(code=4001)
        return

    raw_id = payload.get("id")
    if raw_id is None:
        await websocket.close(code=4001)
        return
    try:
        user_id = int(raw_id)
    except (TypeError, ValueError):
        await websocket.close(code=4001)
        return

    await manager.connect(websocket, user_id)

    try:
        while True:
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        manager.disconnect(websocket, user_id)



@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": "notification_service"}
