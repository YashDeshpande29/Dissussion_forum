"""HTTP client for looking up users from the Auth Service."""

import httpx

from app.config import settings


class AuthClient:

    @staticmethod
    async def get_user(user_id: int) -> dict | None:
        try:
            async with httpx.AsyncClient() as client:
                resp = await client.get(
                    f"{settings.AUTH_SERVICE_URL}/api/users/user/{user_id}",
                    timeout=5.0,
                )
                if resp.status_code == 200:
                    return resp.json()
        except Exception:
            pass
        return None

    @staticmethod
    async def get_users_batch(user_ids: list[int]) -> dict:
        """Fetch multiple users at once. Returns {user_id: user_dict}."""
        if not user_ids:
            return {}
        ids_str = ",".join(str(uid) for uid in set(user_ids))
        try:
            async with httpx.AsyncClient() as client:
                resp = await client.get(
                    f"{settings.AUTH_SERVICE_URL}/api/users/batch",
                    params={"ids": ids_str},
                    timeout=5.0,
                )
                if resp.status_code == 200:
                    users = resp.json()
                    return {u["id"]: u for u in users}
        except Exception:
            pass
        return {}
