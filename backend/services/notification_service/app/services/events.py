"""RabbitMQ event consumer – listens for events and routes them to handlers."""

import asyncio
import json

import aio_pika

from app.config import settings
from app.services.event_handlers import EVENT_HANDLERS


async def start_consuming():
    """Connect to RabbitMQ and consume events forever (runs as background task)."""
    while True:
        try:
            connection = await aio_pika.connect_robust(settings.RABBITMQ_URL)
            channel = await connection.channel()

            exchange = await channel.declare_exchange(
                "forum_events", aio_pika.ExchangeType.TOPIC, durable=True
            )

            queue = await channel.declare_queue("notification_queue", durable=True)

            # Subscribe to all event types we handle
            routing_keys = [
                "thread.created",
                "thread.deleted",
                "comment.created",
                "comment.deleted",
                "like.thread.toggled",
                "like.comment.toggled",
            ]
            for key in routing_keys:
                await queue.bind(exchange, routing_key=key)

            # Process messages as they arrive
            async with queue.iterator() as queue_iter:
                async for message in queue_iter:
                    async with message.process():
                        try:
                            routing_key = message.routing_key
                            body = json.loads(message.body.decode())
                            data = body.get("data", body) if isinstance(body, dict) else body

                            handler = EVENT_HANDLERS.get(routing_key)
                            if handler:
                                await handler(data)
                        except Exception as e:
                            print(f"[Events] Error processing message: {e}")

        except Exception:
            # Retry connection after 5 seconds
            await asyncio.sleep(5)
