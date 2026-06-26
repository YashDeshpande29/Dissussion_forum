# High-Level Design (HLD) — BlogIT Discussion Forum



---

## 1. System Overview

BlogIT is a **discussion forum** where users can:

- Register / Login (JWT authentication)
- Create & join Communities
- Post Threads inside communities
- Comment on threads (with nested replies and @mentions)
- Like threads and comments
- Receive real-time Notifications

The application is split into **3 microservices + 1 API Gateway**, with **Redis** used by the notification service for WebSocket fan-out when scaling instances.

---

## 2. Architecture Diagram

```
                         ┌────────────────────┐
                         │   Frontend (React)  │
                         └────────┬───────────┘
                                  │  HTTP / WebSocket
                                  ▼
                    ┌─────────────────────────────┐
                    │       API Gateway (:5000)    │
                    │  Reverse proxy (httpx)       │
                    │  CORS · WS proxy · /health   │
                    └──────┬──────────┬──────┬─────┘
                           │          │      │
              ┌────────────┘          │      └────────────┐
              ▼                       ▼                   ▼
       ┌──────────┐          ┌──────────────┐     ┌──────────────┐
       │  Auth    │          │  Community   │     │ Notification │
       │ Service  │          │   Service    │     │   Service    │
       │  :5001   │          │    :5002     │     │    :5003     │
       └────┬─────┘          └──────┬───────┘     └──────┬───────┘
            │                       │                    │
            ▼                       ▼                    ├──► Redis (pub/sub, optional)
       ┌─────────┐          ┌──────────────┐     ┌───────────┐     WS fan-out across pods
       │ auth_db │          │ community_db │     │ notif_db  │
       │  (PG)   │          │    (PG)      │     │   (PG)    │
       └─────────┘          └──────┬───────┘     └───────────┘
                                   │                    │
                              ═════╧════════════════════╧═══
                              ║        RabbitMQ            ║
                              ║   (forum_events exchange)  ║
                              ══════════════════════════════

   ──── HTTP (synchronous)
   ═══  RabbitMQ (asynchronous events)

   Community Service ══publish══► RabbitMQ ══consume══► Notification Service
```

---

## 3. Service Descriptions

| Service | Port | Responsibility | Database |
|---------|------|---------------|----------|
| **API Gateway** | 5000 | Reverse proxy, CORS, WebSocket proxy, health check | — |
| **Auth Service** | 5001 | User registration, login, JWT tokens, user profiles, roles | `auth_db` |
| **Community Service** | 5002 | Communities, threads, comments, likes, search, feeds | `community_db` |
| **Notification Service** | 5003 | Persist notifications, RabbitMQ consumers, WebSocket + Redis pub/sub for live updates | `notification_db` |

### Key Consolidation Decision

Communities, threads, comments, and likes are all in **one service** (`community_service`)
sharing **one database** (`community_db`). This means:

- **Thread enrichment** (like counts, comment counts, community info) uses **direct SQL queries**
  instead of HTTP calls between separate services.
- Dramatically reduces latency, eliminates cascading failures, and simplifies the codebase.
- The only cross-service HTTP calls are to `auth_service` for user info.

---

## 4. Communication Patterns

### 4.1 Synchronous — HTTP (Request → Response)

| Caller | Callee | Purpose |
|--------|--------|---------|
| Gateway | Auth Service | Proxy auth/user requests |
| Gateway | Community Service | Proxy community/thread/comment/like requests |
| Gateway | Notification Service | Proxy notification requests |
| Community Service | Auth Service | Fetch user info (names, avatars) for enrichment |
| Notification Service | Auth Service | Fetch usernames for notification display |
| Auth Service | Community Service | `GET /api/threads/count` and `GET /api/comments/count` for admin/moderator dashboard stats |

### 4.2 Asynchronous — RabbitMQ Events (Fire & Forget)

| Publisher | Event | Data |
|-----------|-------|------|
| Community Service | `thread.created` | threadId, title, userId, communityId, memberIds |
| Community Service | `thread.deleted` | threadId, title, userId, deletedBy |
| Community Service | `comment.created` | commentId, threadId, userId, mentions, `commentPayload`, `memberIds`, etc. |
| Community Service | `comment.deleted` | commentId, threadId, userId, deletedBy, `memberIds` |
| Community Service | `like.thread.toggled` | threadId, userId, action, `likeCount`, `likedByUserIds`, … |
| Community Service | `like.comment.toggled` | commentId, threadId, userId, action, `likeCount`, `likedByUserIds`, … |

**Consumer:** Notification Service (binds to all routing keys above)

### 4.3 Real-Time — WebSocket

```
Browser ──WebSocket──► Gateway (:5000/ws) ──proxy──► Notification Service (:5003/ws)
```

- Client sends JWT token as query parameter for authentication.
- **Inbox:** after handling an event, the service persists a row and pushes a JSON payload to that user’s socket(s).
- **Live UI:** the same service emits **broadcast** messages (e.g. `new_thread`, `new_comment`, `like_update`, `comment_like_update`, `thread_deleted`, `comment_deleted`) so open thread/community views can update without polling. Clients filter by `threadId` / `communityId` as needed.
- **Redis:** when `REDIS_URL` is set, notification instances publish to channel `forum:realtime`; each instance runs a subscriber so any pod can deliver WebSocket messages to users connected to that pod.

---

## 5. Authentication Flow

```
┌────────┐                    ┌──────────┐                   ┌──────────┐
│ Client │                    │ Gateway  │                   │  Auth    │
│        │                    │  :5000   │                   │ Service  │
└───┬────┘                    └────┬─────┘                   └────┬─────┘
    │  POST /api/auth/login        │                              │
    │─────────────────────────────►│  proxy to auth_service       │
    │                              │─────────────────────────────►│
    │                              │    { user..., token: "eyJ..." } │
    │                              │◄─────────────────────────────│
    │  { user..., token }         │                              │
    │◄─────────────────────────────│                              │
    │                              │                              │
    │  GET /api/threads/           │                              │
    │  Authorization: Bearer eyJ...│                              │
    │─────────────────────────────►│  proxy to community_service  │
    │                              │──────┐                       │
    │                              │      │ community_service     │
    │                              │      │ decodes JWT locally   │
    │                              │      │ (same JWT_SECRET)     │
    │                              │◄─────┘                       │
    │  [ threads... ]             │                              │
    │◄─────────────────────────────│                              │
```

- Tokens are **stateless JWT** — every service can verify them independently (shared secret). Access token claims used downstream include at least **`id`** (user) and **`role`**.
- No central auth server bottleneck after login.

---

## 6. Technology Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Language | **Python 3.12** | Modern, async support, great ecosystem |
| Web Framework | **FastAPI** | Async, auto docs (Swagger), Pydantic validation |
| ORM | **SQLAlchemy 2.0** | Mature, powerful, supports PostgreSQL |
| Database | **PostgreSQL 15** | Reliable, ACID, supports ARRAY columns |
| Message Broker | **RabbitMQ 3** | Topic exchange for flexible event routing |
| Cache / pub-sub | **Redis 7** | WebSocket fan-out across multiple notification_service instances |
| Auth | **python-jose** (JWT) + **bcrypt** | Stateless tokens + secure password hashing |
| HTTP Client | **httpx** | Async HTTP for inter-service calls |
| WebSocket | **FastAPI WebSocket** + **websockets** | Real-time client notifications |
| Config | **pydantic-settings** | Env variable → typed settings objects |
| Containerization | **Docker + Docker Compose** | One-command startup for all services |

---

## 7. Data Ownership (Database-per-Service)

```
┌──────────────────────────────────────────────────────────────┐
│                    Data Ownership Map                         │
│                                                              │
│  auth_service  ──owns──►  auth_db                            │
│    └── users table                                           │
│                                                              │
│  community_service  ──owns──►  community_db                  │
│    ├── communities table                                     │
│    ├── community_members table                               │
│    ├── threads table                                         │
│    ├── comments table                                        │
│    └── likes table                                           │
│                                                              │
│  notification_service  ──owns──►  notification_db            │
│    └── notifications (userId, fromUserId, type, message,      │
│        read, threadId, commentId, communityId, createdAt)     │
│                                                              │
│  Cross-references (e.g. userId in threads) are plain integer │
│  IDs resolved via HTTP calls to auth_service.                │
└──────────────────────────────────────────────────────────────┘
```

---

## 8. Deployment Architecture (Docker Compose)

```
9 application containers (plus images):
├── 3 PostgreSQL databases  (auth_db, community_db, notification_db)
├── 1 RabbitMQ broker       (management UI at :15672)
├── 1 Redis                 (notification_service WebSocket pub/sub)
├── 3 Application services  (auth:5001, community:5002, notification:5003)
└── 1 API Gateway           (gateway:5000)
```

All services run as separate Docker containers, each with its own `Dockerfile`.
`docker-compose.yml` orchestrates the entire stack.

**Host port mapping (defaults):** PostgreSQL `5433` / `5434` / `5435`, RabbitMQ `5672` + `15672`, Redis `6379`, APIs `5000`–`5003`.

---

## 9. Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **3 services** | Communities, threads, comments, likes are tightly coupled — keeping them in one DB avoids expensive inter-service HTTP calls for enrichment |
| **Separate DB per service** | Services can evolve independently; no schema coupling |
| **JWT with shared secret** | Stateless auth — every service verifies tokens locally |
| **RabbitMQ topic exchange** | Flexible routing — notification service subscribes to specific event types |
| **API Gateway** | Single entry point — frontend only needs one URL |
| **httpx async client** | Non-blocking inter-service HTTP calls |
| **WebSocket via gateway** | Clients connect to one endpoint; gateway proxies to notification service |
| **Redis + realtime bridge** | Horizontal scale of `notification_service` without losing WS delivery to the right user |

---

## 10. Frontend (summary)

| Item | Detail |
|------|--------|
| Stack | React (Vite), context for user and WebSocket |
| Entry | Single-page app; API base URL via environment (gateway) |
| Main areas | Home, communities list/detail, thread view (nested comments, likes, mentions), create/edit thread, profiles, search, admin/moderator dashboards, notifications panel |
| Real-time | `SocketContext` connects to gateway `/ws?token=…`; handles inbox pushes and broadcast events for live thread/like/comment updates |

---

## 11. Scalability Considerations

| Concern | Solution |
|---------|----------|
| High read traffic | Scale community_service horizontally (multiple instances behind load balancer) |
| Notification storms | RabbitMQ provides backpressure; durable queue ensures no message loss |
| Database bottleneck | Each service has its own DB — can scale independently |
| Gateway bottleneck | Stateless — easily horizontally scalable |
| Large communities | `thread.created` includes `memberIds` for inbox targeting; live `new_comment` uses broadcast so thread viewers outside the member list still get updates |
| Multiple notification pods | Redis pub/sub (`forum:realtime`) + per-instance WebSocket `ConnectionManager` |
