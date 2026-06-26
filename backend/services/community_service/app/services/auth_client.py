"""HTTP client for calling the Auth Service to get user info."""
from urllib.parse import quote

import httpx
from app.config import settings


class AuthClient:

    @staticmethod
    async def get_user(user_id: int) -> dict | None:
        async with httpx.AsyncClient(timeout=5.0) as client:
            try:
                resp = await client.get(
                    f"{settings.AUTH_SERVICE_URL}/api/users/user/{user_id}"
                )
                if resp.status_code == 200:
                    return resp.json()
            except httpx.RequestError:
                pass
        return None

    @staticmethod
    async def get_users_batch(user_ids: list[int]) -> dict[int, dict]:
        if not user_ids:
            return {}
        ids_str = ",".join(str(uid) for uid in set(user_ids))
        async with httpx.AsyncClient(timeout=5.0) as client:
            try:
                resp = await client.get(
                    f"{settings.AUTH_SERVICE_URL}/api/users/batch",
                    params={"ids": ids_str},
                )
                if resp.status_code == 200:
                    users = resp.json()
                    return {u["id"]: u for u in users}
            except httpx.RequestError:
                pass
        return {}

    @staticmethod
    async def get_user_by_username(username: str) -> dict | None:
        """Look up a user by exact username (for @mentions)."""
        if not username or not str(username).strip():
            return None
        safe = quote(str(username).strip(), safe="")
        async with httpx.AsyncClient(timeout=5.0) as client:
            try:
                resp = await client.get(
                    f"{settings.AUTH_SERVICE_URL}/api/users/by-username/{safe}"
                )
                if resp.status_code == 200:
                    return resp.json()
            except httpx.RequestError:
                pass
        return None
