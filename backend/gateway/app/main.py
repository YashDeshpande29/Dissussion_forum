"""API Gateway: forwards REST + WebSocket requests to microservices."""

import asyncio
import httpx
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

from app.config import settings, SERVICE_MAP

# Shared HTTP client (reused across requests for performance)
http_client: httpx.AsyncClient | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global http_client
    http_client = httpx.AsyncClient(timeout=30.0)
    print("[Gateway] Started ✓")
    yield
    await http_client.aclose()
    print("[Gateway] Shut down ✓")


app = FastAPI(
    title="Discussion Forum – API Gateway",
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


def _resolve_service(path: str) -> str | None:
    """Find which microservice handles this URL path."""
    for prefix, url in SERVICE_MAP.items():
        if path.startswith(prefix):
            return url
    return None


@app.api_route("/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"])
async def proxy(request: Request, path: str):
    """Forward any REST request to the correct microservice."""
    target_url = _resolve_service(f"/{path}")

    if target_url is None:
        return JSONResponse(
            status_code=404,
            content={"detail": f"No service found for path: /{path}"},
        )

    url = f"{target_url}/{path}"
    if request.url.query:
        url += f"?{request.url.query}"

    headers = dict(request.headers)
    headers.pop("host", None)

    body = await request.body()

    try:
        response = await http_client.request(
            method=request.method,
            url=url,
            headers=headers,
            content=body,
        )
        return StreamingResponse(
            content=iter([response.content]),
            status_code=response.status_code,
            headers=dict(response.headers),
        )

    except httpx.ConnectError:
        return JSONResponse(
            status_code=503,
            content={"detail": f"Service unavailable for path: /{path}"},
        )
    except httpx.TimeoutException:
        return JSONResponse(
            status_code=504,
            content={"detail": "Service timed out"},
        )


@app.websocket("/ws")
async def websocket_proxy(websocket: WebSocket):
    """Proxy WebSocket connections to the notification service."""
    token = websocket.query_params.get("token")
    if not token:
        await websocket.close(code=4001)
        return

    await websocket.accept()

    ws_url = f"ws://{settings.NOTIFICATION_SERVICE_URL.replace('http://', '')}/ws?token={token}"

    upstream = None
    try:
        import websockets
        upstream = await websockets.connect(ws_url)

        async def forward_to_upstream():
            try:
                while True:
                    data = await websocket.receive_text()
                    await upstream.send(data)
            except (WebSocketDisconnect, Exception):
                pass

        async def forward_to_client():
            try:
                async for message in upstream:
                    await websocket.send_text(message)
            except Exception:
                pass

        task_up = asyncio.create_task(forward_to_upstream())
        task_down = asyncio.create_task(forward_to_client())

        done, pending = await asyncio.wait(
            [task_up, task_down], return_when=asyncio.FIRST_COMPLETED
        )
        for t in pending:
            t.cancel()
            try:
                await t
            except asyncio.CancelledError:
                pass

    except Exception as e:
        print(f"[Gateway] WebSocket proxy error: {e}")
    finally:
        if upstream:
            try:
                await upstream.close()
            except Exception:
                pass
        try:
            await websocket.close()
        except Exception:
            pass


@app.get("/health")
async def aggregated_health():
    """Check if all microservices are healthy."""
    services = {
        "auth_service": settings.AUTH_SERVICE_URL,
        "community_service": settings.COMMUNITY_SERVICE_URL,
        "notification_service": settings.NOTIFICATION_SERVICE_URL,
    }

    results = {}
    overall = True

    for name, url in services.items():
        try:
            resp = await http_client.get(f"{url}/health", timeout=3.0)
            results[name] = resp.json() if resp.status_code == 200 else {"status": "unhealthy"}
        except Exception:
            results[name] = {"status": "unreachable"}
            overall = False

    return {
        "status": "healthy" if overall else "degraded",
        "service": "gateway",
        "services": results,
    }
