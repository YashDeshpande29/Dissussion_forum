"""Manages WebSocket connections per user for real-time notifications."""

import json
from collections import defaultdict

from fastapi import WebSocket


class ConnectionManager:

    def __init__(self):
        # Each user can have multiple connections (e.g. multiple browser tabs)
        self.active_connections: dict[int, list[WebSocket]] = defaultdict(list)

    async def connect(self, websocket: WebSocket, user_id: int):
        await websocket.accept()
        self.active_connections[user_id].append(websocket)

    def disconnect(self, websocket: WebSocket, user_id: int):
        conns = self.active_connections.get(user_id, [])
        if websocket in conns:
            conns.remove(websocket)
        if not conns:
            self.active_connections.pop(user_id, None)

    async def send_to_user(self, user_id: int, data: dict):
        """Send a message to all connections of a specific user."""
        conns = self.active_connections.get(user_id, [])
        dead = []
        for ws in conns:
            try:
                await ws.send_text(json.dumps(data))
            except Exception:
                dead.append(ws)
        # Clean up broken connections
        for ws in dead:
            self.disconnect(ws, user_id)

    async def broadcast(self, data: dict):
        """Send a message to every connected user."""
        for user_id in list(self.active_connections.keys()):
            await self.send_to_user(user_id, data)


manager = ConnectionManager()
