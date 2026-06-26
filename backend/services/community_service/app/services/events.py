"""Publishes events to RabbitMQ for the notification service to consume."""
import json
from datetime import date, datetime
from typing import Any

import aio_pika
from app.config import settings


def _json_default(obj: Any) -> str:
    if isinstance(obj, (datetime, date)):
        return obj.isoformat()
    raise TypeError(f"not JSON serializable: {type(obj)!r}")

_connection = None
_channel = None


async def get_channel():
    global _connection, _channel
    if not _connection or _connection.is_closed:
        _connection = await aio_pika.connect_robust(settings.RABBITMQ_URL)
        _channel = await _connection.channel()
        await _channel.declare_exchange("forum_events", aio_pika.ExchangeType.TOPIC, durable=True)
    return _channel


async def publish_event(event_type: str, data: dict):
    """Publish an event to the forum_events exchange."""
    global _connection, _channel
    try:
        channel = await get_channel()
        exchange = await channel.get_exchange("forum_events")
        message = aio_pika.Message(
            body=json.dumps(
                {"type": event_type, "data": data},
                default=_json_default,
            ).encode(),
            content_type="application/json",
        )
        await exchange.publish(message, routing_key=event_type)
    except Exception:
        # Reset connection on failure so next call retries
        _connection = None
        _channel = None
