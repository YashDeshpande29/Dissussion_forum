"""
Sends WebSocket messages to connected clients.
With Redis: publishes to pub/sub so all instances get the message.
Without Redis: sends directly through the local ConnectionManager.
"""

from __future__ import annotations

import asyncio
import json
from typing import Any

import redis.asyncio as redis

from app.services.websocket_manager import manager

REALTIME_CHANNEL = "forum:realtime"

_redis_client: redis.Redis | None = None
_subscriber_task: asyncio.Task | None = None


def _redis_url() -> str | None:
    from app.config import settings

    url = getattr(settings, "REDIS_URL", None)
    if not url or not str(url).strip():
        return None
    return str(url).strip()


async def get_redis() -> redis.Redis | None:
    global _redis_client
    url = _redis_url()
    if not url:
        return None
    if _redis_client is None:
        _redis_client = redis.from_url(url, decode_responses=True)
    return _redis_client


async def _dispatch_local(op: str, body: dict[str, Any]) -> None:
    if op == "user":
        await manager.send_to_user(int(body["userId"]), body["data"])
    elif op == "users":
        for uid in body.get("userIds") or []:
            await manager.send_to_user(int(uid), body["data"])
    elif op == "broadcast":
        await manager.broadcast(body["data"])


async def emit_user(user_id: int, data: dict) -> None:
    r = await get_redis()
    if r:
        await r.publish(
            REALTIME_CHANNEL,
            json.dumps({"op": "user", "userId": user_id, "data": data}),
        )
    else:
        await manager.send_to_user(user_id, data)


async def emit_users(user_ids: list[int], data: dict) -> None:
    if not user_ids:
        return
    r = await get_redis()
    if r:
        await r.publish(
            REALTIME_CHANNEL,
            json.dumps({"op": "users", "userIds": user_ids, "data": data}),
        )
    else:
        for uid in user_ids:
            await manager.send_to_user(uid, data)


async def emit_broadcast(data: dict) -> None:
    r = await get_redis()
    if r:
        await r.publish(
            REALTIME_CHANNEL,
            json.dumps({"op": "broadcast", "data": data}),
        )
    else:
        await manager.broadcast(data)


async def _subscriber_loop(redis_url: str) -> None:
    client = redis.from_url(redis_url, decode_responses=True)
    pubsub = client.pubsub()
    await pubsub.subscribe(REALTIME_CHANNEL)
    try:
        while True:
            msg = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
            if msg is None or msg.get("type") != "message":
                continue
            try:
                body = json.loads(msg["data"])
                await _dispatch_local(body["op"], body)
            except Exception:
                pass
    except asyncio.CancelledError:
        raise
    except Exception:
        pass
    finally:
        await pubsub.unsubscribe(REALTIME_CHANNEL)
        await client.aclose()


def start_subscriber_task() -> asyncio.Task | None:
    """Start background Redis subscriber if REDIS_URL is configured."""
    global _subscriber_task
    url = _redis_url()
    if not url:
        return None
    if _subscriber_task and not _subscriber_task.done():
        return _subscriber_task
    _subscriber_task = asyncio.create_task(_subscriber_loop(url))
    return _subscriber_task


async def stop_subscriber_task() -> None:
    global _subscriber_task, _redis_client
    if _subscriber_task and not _subscriber_task.done():
        _subscriber_task.cancel()
        try:
            await _subscriber_task
        except asyncio.CancelledError:
            pass
    _subscriber_task = None
    if _redis_client is not None:
        await _redis_client.aclose()
        _redis_client = None
