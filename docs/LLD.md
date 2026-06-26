# Low-Level Design (LLD) — BlogIT Discussion Forum



## Table of Contents

1. [Auth Service](#1-auth-service)
2. [Community Service](#2-community-service)
3. [Notification Service](#3-notification-service)
4. [API Gateway](#4-api-gateway)
5. [Inter-Service Communication Contracts](#5-inter-service-communication-contracts)
6. [Event Schemas (RabbitMQ)](#6-event-schemas-rabbitmq)
7. [WebSocket Live Message Types](#7-websocket-live-message-types)
8. [Frontend Application](#8-frontend-application)
9. [Error Handling Patterns](#9-error-handling-patterns)

---

## 1. Auth Service

**Port:** 5001 · **Database:** `auth_db` · **Routers:** The same route module is mounted at **`/api/auth`** and **`/api/users`**, so every path below exists under both prefixes (e.g. `/api/auth/login` and `/api/users/login`).

### 1.1 Internal Architecture

```
auth_service/
├── app/
│   ├── main.py           # FastAPI app; includes router twice (auth + users prefixes)
│   ├── config.py         # DATABASE_URL, JWT_SECRET, COMMUNITY_SERVICE_URL, …
│   ├── database.py       # SQLAlchemy engine + session factory
│   ├── dependencies.py   # Password hashing, JWT encode/decode, auth guards
│   ├── models/user.py    # User SQLAlchemy model
│   ├── schemas/user.py   # Pydantic request/response models
│   ├── services/auth.py  # Business logic (register, login, CRUD, platform stats)
│   └── routes/auth.py    # All endpoints (shared by both prefixes)
├── Dockerfile
└── requirements.txt
```

### 1.2 API Endpoints

Paths are shown once; call via **`/api/auth/...`** or **`/api/users/...`**.

| Method | Endpoint | Auth | Request / query | Response (shape) | Description |
|--------|----------|------|-----------------|------------------|-------------|
| POST | `/register` | No | `{ username, email, password, profilePic? }` | User fields | Create user (`username` normalized lowercase; pattern `^[a-zA-Z0-9_]+$`) |
| POST | `/login` | No | `{ email, password }` | User fields + `token` (JWT) | JWT payload: `{ id, role }` |
| POST | `/password-reset` | Yes | `{ currentPassword, newPassword }` | `{ message }` | Change password |
| GET | `/me` | Yes | — | `UserResponse` | Current user profile |
| GET | `/logout` | Yes | — | `{ message }` | Hint for client-side token removal |
| GET | `/user/{user_id}` | No | — | `UserResponse` | Public profile by ID |
| PUT | `/user/{user_id}` | Yes | `UserUpdate` | `UserResponse` | Update profile (owner or admin) |
| DELETE | `/user/{user_id}` | Yes | — | `{ message }` | Delete user (owner or admin) |
| GET | `/batch` | No | `?ids=1,2,3` (comma-separated) | `[UserResponse, …]` | Batch lookup (internal; used by other services) |
| GET | `/search/{query}` | No | path | `[UserResponse, …]` | Username substring search (`ilike`) |
| GET | `/by-username/{username}` | No | path (URL-encoded) | `UserResponse` | Exact username match (case-insensitive); used for @mentions |
| GET | `/all` | Yes | — | `[UserResponse, …]` | All users (**admin** or **moderator** only) |
| PUT | `/role/{user_id}` | Yes | `RoleUpdate` | `UserResponse` | Set role (**admin** only): `admin` \| `moderator` \| `member` |
| GET | `/stats` | Yes | — | `{ totalUsers, totalThreads, totalComments }` | Platform totals (**admin** or **moderator**); threads/comments from community_service |

### 1.3 Key Logic

#### Registration Flow
```
Client → POST /register → Validate unique email/username → Hash password (bcrypt)
       → Insert user → Return user object
```

#### Login Flow
```
Client → POST /login → Verify email exists → Verify password (bcrypt)
       → Create JWT { id, role } → Return user object with token field
```

#### Stats Endpoint
```
GET /stats (admin/mod) → Count users in auth_db
        → GET community_service /api/threads/count  → totalThreads
        → GET community_service /api/comments/count → totalComments
```

### 1.4 Dependencies Module

| Function | Purpose |
|----------|---------|
| `hash_password(pw)` | bcrypt hash |
| `verify_password(pw, hash)` | bcrypt verify |
| `create_access_token(data)` | Encode JWT with expiry |
| `decode_access_token(token)` | Decode and validate JWT |
| `get_current_user(credentials)` | FastAPI Depends – extract user from Bearer token |

---

## 2. Community Service

**Port:** 5002 · **Database:** `community_db` · **Prefixes:** `/api/communities`, `/api/threads`, `/api/comments`, `/api/likes`

### 2.1 Internal Architecture

```
community_service/
├── app/
│   ├── main.py             # FastAPI app, 4 routers, table creation, PG thread.photo migration
│   ├── config.py           # DATABASE_URL, JWT_SECRET, RABBITMQ_URL, AUTH_SERVICE_URL
│   ├── database.py         # SQLAlchemy engine + session
│   ├── dependencies.py     # JWT decode, get_current_user, get_optional_user
│   ├── models/
│   │   ├── community.py    # Community + CommunityMember
│   │   ├── thread.py       # Thread
│   │   ├── comment.py      # Comment (parentId nesting) + mention regex helper
│   │   └── like.py         # Like (thread XOR comment)
│   ├── schemas/
│   │   ├── community.py    # CommunityCreate, CommunityUpdate, …
│   │   ├── thread.py       # ThreadCreate, ThreadUpdate, ThreadResponse
│   │   └── comment.py      # CommentCreate, CommentUpdate, CommentResponse
│   ├── services/
│   │   ├── auth_client.py  # GET user, batch, by-username (mentions)
│   │   └── events.py       # aio_pika publish to forum_events (JSON body { type, data })
│   └── routes/
│       ├── communities.py
│       ├── threads.py
│       ├── comments.py
│       └── likes.py
├── Dockerfile
└── requirements.txt
```

### 2.2 Community Endpoints (`/api/communities`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/create` | Yes | Create community; creator becomes member |
| GET | `/all` | No | Paginated list (`page`, `limit`, optional `search`) |
| GET | `/my` | Yes | Communities the current user has joined |
| GET | `/community/{community_id}` | No | Single community (+ creator name, member count) |
| GET | `/by-name/{name}` | No | Lookup by URL slug / name |
| PUT | `/community/{community_id}` | Yes | Update (creator or community mod) |
| DELETE | `/community/{community_id}` | Yes | Delete (creator or admin) |
| POST | `/community/{community_id}/join` | Yes | Join |
| POST | `/community/{community_id}/leave` | Yes | Leave |
| GET | `/community/{community_id}/members` | No | Members with usernames (batch auth) |
| GET | `/community/{community_id}/is-member/{user_id}` | No | Membership check |
| PUT | `/community/{community_id}/members/{user_id}` | Yes | Change member role in community |
| POST | `/community/{community_id}/kick/{user_id}` | Yes | Remove member |
| GET | `/search` | No | `?q=` search by name / displayName |

### 2.3 Thread Endpoints (`/api/threads`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/create` | Yes | Create thread (must be community member) |
| GET | `/all` | Optional | Paginated list: `page`, `limit`, optional `community`, `feed=joined` (requires JWT) |
| GET | `/count` | No | **Internal:** total thread count (auth stats) |
| GET | `/thread/{thread_id}` | No | Single enriched thread |
| GET | `/internal/{thread_id}` | No | Raw thread row (internal) |
| PUT | `/thread/{thread_id}` | Yes | Update (author, global admin/mod, or community creator/mod) |
| DELETE | `/thread/{thread_id}` | Yes | Delete (same rules as update) |
| GET | `/search` | No | `q`, `tag`, `community`, `page`, `limit` |
| GET | `/user/{user_id}` | No | All threads by author (enriched) |

#### Thread Enrichment

Like count, `likedByUserIds`, comment count, and community fields come from **local SQL**. Author username/avatar from **auth_service** (single user or batch for lists).

### 2.4 Comment Endpoints (`/api/comments`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/create` | Yes | Create comment (`threadId`, `content`, optional `parentId`) |
| GET | `/thread/{thread_id}` | No | All comments for thread (enriched, ordered by `createdAt`) |
| GET | `/thread/{thread_id}/count` | No | Count for one thread |
| GET | `/count` | No | **Internal:** total comment count (auth stats) |
| GET | `/internal/{comment_id}` | No | Raw comment (internal) |
| PUT | `/comment/{comment_id}` | Yes | Update (owner or global admin/mod) |
| DELETE | `/comment/{comment_id}` | Yes | Delete (owner or global admin/mod) |

#### @Mentions

`Comment.extract_mentions` pulls `@username` tokens; each is resolved via `GET /api/users/by-username/{username}` on auth. Resolved **user IDs** are sent in the `comment.created` event as `mentions`.

### 2.5 Like Endpoints (`/api/likes`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/thread/{thread_id}` | Yes | Toggle thread like → `{ action, likeCount, likedByUserIds }` |
| POST | `/comment/{comment_id}` | Yes | Toggle comment like → same shape |
| GET | `/thread/{thread_id}/info` | No | `{ likeCount, likedByUserIds }` |
| GET | `/comment/{comment_id}/info` | No | `{ likeCount }` |
| GET | `/thread/{thread_id}/users` | No | Users who liked (id, username, profilePic) |

#### Toggle Logic

Insert like if missing → `liked`; delete if present → `unliked`. Then publish `like.*.toggled` with current aggregate counts and liker list.

### 2.6 Events Published

Message body: `{"type": "<routing_key>", "data": { ... }}` (see [§6](#6-event-schemas-rabbitmq)).

| Routing key | When | Notable `data` fields |
|---------------|------|------------------------|
| `thread.created` | After create | `threadPayload` (enriched thread dict), `memberIds`, `username`, `communityName`, … |
| `thread.deleted` | After delete | `deletedBy`, `communityId`, … |
| `comment.created` | After create | `mentions` (user IDs), `memberIds`, `commentPayload`, `parentId`, `threadTitle`, … |
| `comment.deleted` | After delete | `deletedBy`, `memberIds`, `communityId`, … |
| `like.thread.toggled` | After toggle | `action`, `likeCount`, `likedByUserIds`, `threadTitle`, … |
| `like.comment.toggled` | After toggle | `action`, `likeCount`, `likedByUserIds`, … |

---

## 3. Notification Service

**Port:** 5003 · **Database:** `notification_db` · **Prefix:** `/api/notifications`

### 3.1 Internal Architecture

```
notification_service/
├── app/
│   ├── main.py                 # Lifespan: DB schema tweak, RabbitMQ task, Redis subscriber
│   ├── config.py               # + REDIS_URL
│   ├── database.py             # SQLAlchemy engine + session
│   ├── dependencies.py         # JWT decode, get_current_user
│   ├── models/notification.py  # userId, fromUserId, type, message, read, threadId, commentId, communityId
│   ├── schemas/notification.py # NotificationResponse (+ fromUsername), UnreadCountResponse
│   ├── services/
│   │   ├── auth_client.py      # Batch user lookup for REST enrichment
│   │   ├── websocket_manager.py# user_id → [WebSocket, …]
│   │   ├── realtime_bridge.py  # emit_user / emit_users / emit_broadcast → Redis or local manager
│   │   ├── event_handlers.py   # Persist + push; broadcast live events
│   │   └── events.py           # aio_pika consumer, durable notification_queue
│   └── routes/notifications.py
├── Dockerfile
└── requirements.txt
```

### 3.2 REST Endpoints (`/api/notifications`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/all` | Yes | Paginated (`skip`, `limit`); each row enriched with `fromUsername` via auth batch |
| GET | `/unread` | Yes | Get unread notifications only |
| GET | `/unread-count` | Yes | Count of unread notifications |
| PUT | `/{id}/read` | Yes | Mark one notification as read |
| PUT | `/read-all` | Yes | Mark all notifications as read |
| DELETE | `/{id}` | Yes | Delete a notification |
| DELETE | `/clear-all` | Yes | Delete all notifications |

### 3.3 WebSocket Endpoint

```
WS /ws?token=<jwt>
```

1. Client connects with JWT as query parameter.
2. Server decodes token → extracts `user_id`.
3. `ConnectionManager.connect(ws, user_id)` registers the connection.
4. Server keeps connection alive (client can send "ping", server responds "pong").
5. When an event is processed, `manager.send_to_user(user_id, data)` pushes JSON.
6. On disconnect, `ConnectionManager.disconnect(ws, user_id)` cleans up.

### 3.4 Event Processing Flow

```
RabbitMQ → events.py → json.loads body → data = body["data"]
         → EVENT_HANDLERS[routing_key](data)
         → Handler may: INSERT Notification + emit_user (inbox)
         → Handler may: emit_broadcast / emit_users (live UI, no DB row)
```


### 3.5 Event Handlers

| Event | Inbox (persisted) | Live WebSocket (typical `type` field) |
|-------|-------------------|--------------------------------------|
| `thread.created` | Members except author (`thread_created`) | `new_thread` broadcast (payload from `threadPayload`) |
| `thread.deleted` | Author if deleted by another (`thread_deleted`) | `thread_deleted` broadcast |
| `comment.created` | One notification per target user, priority: mention > reply-to-comment > thread author (`user_mentioned`, `comment_reply`, `post_reply`) | `new_comment` broadcast (`commentPayload` + metadata) |
| `comment.deleted` | Author if deleted by another (`comment_deleted`) | `comment_deleted` to `memberIds` (Redis `emit_users` or local) |
| `like.thread.toggled` | Thread author on `action=="liked"` (`like_thread`) | `like_update` broadcast (`threadId`, `likeCount`, `likedByUserIds`) |
| `like.comment.toggled` | Comment author on `liked` (`like_comment`) | `comment_like_update` broadcast |

### 3.6 WebSocket Manager

```python
class ConnectionManager:
    active_connections: dict[int, list[WebSocket]]  # user_id → [ws1, ws2, ...]

    async def connect(ws, user_id)      # Accept + register
    def disconnect(ws, user_id)          # Remove from dict
    async def send_to_user(user_id, data) # Send JSON to all connections of a user
    async def broadcast(data)            # Send to everyone (rarely used)
```

A user can have **multiple connections** (multiple browser tabs).

---

## 4. API Gateway

**Port:** 5000

### 4.1 Internal Architecture

```
gateway/
├── app/
│   ├── main.py    # Lifespan: shared httpx.AsyncClient; catch-all proxy + /ws + /health
│   └── config.py  # SERVICE_MAP
├── Dockerfile
└── requirements.txt
```

### 4.2 Route Mapping

```python
SERVICE_MAP = {
    "/api/auth":           "http://auth_service:5001",
    "/api/users":          "http://auth_service:5001",
    "/api/communities":    "http://community_service:5002",
    "/api/threads":        "http://community_service:5002",
    "/api/comments":       "http://community_service:5002",
    "/api/likes":          "http://community_service:5002",
    "/api/notifications":  "http://notification_service:5003",
}
```

### 4.3 Proxy Logic

```
Incoming request → Match path prefix in SERVICE_MAP
  → Forward with same method, headers, body, query string
  → Stream response back to client
  → On ConnectError: 503 Service Unavailable
  → On Timeout: 504 Gateway Timeout
  → On no match: 404 Not Found
```

### 4.4 WebSocket Proxy

```
Client ──ws://gateway:5000/ws?token=JWT──►
  Gateway accepts → Connects to ws://notification_service:5003/ws?token=JWT
  Bidirectional forwarding:
    Client → Gateway → Notification Service
    Notification Service → Gateway → Client
```

### 4.5 Health Aggregation

```
GET /health → Check auth_service/health, community_service/health, notification_service/health
  → Return { status: "healthy"|"degraded", services: { ... } }
```

---

## 5. Inter-Service Communication Contracts

### 5.1 Auth Service (called by Community & Notification)

| Endpoint | Called By | Purpose |
|----------|-----------|---------|
| `GET /api/users/user/{id}` | Community, Notification | Single user JSON |
| `GET /api/users/batch?ids=1,2,3` | Community, Notification | Batch user list → built into id map |
| `GET /api/users/by-username/{username}` | Community | Resolve @mention to user (URL-encoded username) |
| `GET /api/users/search/{query}` | Community | Optional list/search UX |

### 5.2 Community Service (called by Auth)

| Endpoint | Called By | Purpose |
|----------|-----------|---------|
| `GET /api/threads/count` | Auth | Platform thread total (`{ count }`) |
| `GET /api/comments/count` | Auth | Platform comment total (`{ count }`) |

---

## 6. Event Schemas (RabbitMQ)

### Exchange Configuration

```
Exchange: forum_events
Type:     topic
Durable:  yes

Queue: notification_queue
Bindings: thread.created, thread.deleted, comment.created,
          comment.deleted, like.thread.toggled, like.comment.toggled
```

### Event Payloads (representative)

#### `thread.created`
```json
{
  "threadId": 42,
  "title": "My First Thread",
  "userId": 1,
  "username": "john",
  "communityId": 5,
  "communityName": "Python",
  "memberIds": [2, 3, 7, 8],
  "threadPayload": { "...": "enriched thread dict from community service" }
}
```

#### `comment.created`
```json
{
  "commentId": 99,
  "threadId": 42,
  "userId": 3,
  "username": "jane",
  "parentId": null,
  "content": "Hello @alice",
  "threadTitle": "My First Thread",
  "threadAuthorId": 1,
  "parentCommentAuthorId": null,
  "communityId": 5,
  "mentions": [8],
  "memberIds": [2, 3, 7, 8],
  "commentPayload": { "...": "enriched comment dict" }
}
```

#### `like.thread.toggled`
```json
{
  "threadId": 42,
  "threadAuthorId": 1,
  "userId": 3,
  "username": "jane",
  "threadTitle": "My First Thread",
  "action": "liked",
  "likeCount": 12,
  "likedByUserIds": [1, 3, 9]
}
```

Consumer parses envelope: `{"type": "thread.created", "data": { ... }}` (or legacy flat `data` fallback).

---

## 7. WebSocket Live Message Types

Clients should branch on JSON `type`. Common values:

| `type` | Source | Client use |
|--------|--------|--------------|
| `new_thread` | `thread.created` handler | Prepend to feeds / community lists |
| `new_comment` | `comment.created` | Append/update comment tree when `threadId` matches |
| `like_update` | `like.thread.toggled` | Refresh thread like count + avatars |
| `comment_like_update` | `like.comment.toggled` | Refresh comment like UI |
| `thread_deleted` | `thread.deleted` | Remove thread from UI |
| `comment_deleted` | `comment.deleted` | Remove comment; may target `memberIds` connections |
| (inbox) | After DB insert | Same row shape as REST (`id`, `type`, `message`, `threadId`, …) |

---

## 8. Frontend Application

```
frontend/src/
├── api.js                 # HTTP helpers to gateway
├── App.jsx                # Routes
├── main.jsx
├── context/
│   ├── UserContext.jsx
│   └── SocketContext.jsx  # WebSocket to /ws?token=
├── pages/
│   ├── Home.jsx, Login.jsx, Register.jsx, LogOut.jsx
│   ├── Communities.jsx, CommunityView.jsx, CreateCommunity.jsx, CommunitySettings.jsx
│   ├── ThreadView.jsx, CreateThread.jsx, EditThread.jsx
│   ├── Profile.jsx, SearchResults.jsx
│   └── AdminDashboard.jsx, ModeratorDashboard.jsx
└── components/
    ├── Navbar.jsx, Footer.jsx, Loader.jsx
    ├── ThreadCard.jsx, CommunityCard.jsx, NestedComment.jsx, LikeButton.jsx
    └── NotificationPanel.jsx
```

Environment: base URL for REST points at the **gateway** (e.g. `VITE_API_URL`).

---

## 9. Error Handling Patterns

### HTTP Status Codes

| Code | Meaning | When Used |
|------|---------|-----------|
| 200 | OK | Successful GET/PUT/DELETE |
| 201 | Created | Successful POST (new resource) |
| 400 | Bad Request | Validation failure |
| 401 | Unauthorized | Missing or invalid JWT |
| 403 | Forbidden | User lacks permission |
| 404 | Not Found | Resource doesn't exist |
| 409 | Conflict | Duplicate (e.g., username taken) |
| 503 | Service Unavailable | Downstream service unreachable |
| 504 | Gateway Timeout | Downstream service too slow |

### Inter-Service Failure

```python
# Community Service calling Auth Service
try:
    user = await AuthClient.get_user(user_id)
except Exception:
    user = None  # Graceful degradation — return data without username
```

### RabbitMQ Consumer Retry

```python
# Notification Service event consumer
while True:
    try:
        connection = await aio_pika.connect_robust(RABBITMQ_URL)
        # ... consume messages ...
    except Exception:
        await asyncio.sleep(5)  # Retry in 5 seconds
```
