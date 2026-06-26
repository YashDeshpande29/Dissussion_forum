# BlogIT Forum — Microservice Architecture

## Overview

BlogIT is a discussion forum platform built with **FastAPI** and decomposed into
**3 microservices** that communicate via **HTTP** (synchronous) and
**RabbitMQ** (asynchronous events).

```
                      ┌──────────────────┐
                      │   API Gateway    │ :5000
                      └──────┬───────────┘
              ┌──────────────┼──────────────┐
         ┌────▼──┐    ┌──────▼──────┐  ┌────▼────────┐
         │ Auth  │    │  Community  │  │ Notification │
         │:5001  │    │   :5002     │  │ :5003 + WS   │
         └──┬────┘    └──────┬──────┘  └──────┬───────┘
            │                │                │
        [auth_db]     [community_db]   [notification_db]
                             │                │
                        [  RabbitMQ  ] ◄───────┘
```

## Services

| Service              | Port | Owns                                              | Description                                             |
|----------------------|------|---------------------------------------------------|---------------------------------------------------------|
| **Auth Service**     | 5001 | `users`                                           | Register, login, password reset, user CRUD, roles       |
| **Community Service**| 5002 | `communities`, `members`, `threads`, `comments`, `likes` | Community CRUD, threads, comments, likes, search   |
| **Notification Service** | 5003 | `notifications`                               | Real-time notifications via WebSocket + RabbitMQ events |
| **API Gateway**      | 5000 | —                                                 | Reverse proxy, CORS, WebSocket proxy, health check      |

## Quick Start (Docker)

```bash
cd backend
docker-compose up --build

# Gateway available at http://localhost:5000
# RabbitMQ dashboard at http://localhost:15672 (guest/guest)
```

## Quick Start (Local Development)

### Prerequisites
- Python 3.12+
- PostgreSQL 15+
- RabbitMQ 3.x

### 1. Create databases
```sql
CREATE DATABASE auth_db;
CREATE DATABASE community_db;
CREATE DATABASE notification_db;
```

### 2. Run each service
```bash
# Terminal 1 — Auth Service
cd backend/services/auth_service
pip install -r requirements.txt
uvicorn app.main:app --port 5001 --reload

# Terminal 2 — Community Service
cd backend/services/community_service
pip install -r requirements.txt
uvicorn app.main:app --port 5002 --reload

# Terminal 3 — Notification Service
cd backend/services/notification_service
pip install -r requirements.txt
uvicorn app.main:app --port 5003 --reload

# Terminal 4 — Gateway
cd backend/gateway
pip install -r requirements.txt
uvicorn app.main:app --port 5000 --reload
```

## Architecture Decisions

### Inter-Service Communication
- **Synchronous (HTTP/httpx)**: Used when a service needs data from another
  service (e.g., community service fetches user info from auth service).
- **Asynchronous (RabbitMQ)**: Used for side effects like notifications.
  Community service publishes events; notification service consumes them.

### Key Improvement: Shared Database for Related Entities
- Communities, threads, comments, and likes all live in `community_db`.
- This means thread enrichment (like counts, comment counts, community info)
  uses **direct SQL queries** instead of HTTP calls between services.
- Dramatically reduces latency and eliminates cascading failures.

### Authentication
- JWT tokens include `id`, `username`, `email`, and `role` in the payload.
- Every service independently verifies tokens using the shared `JWT_SECRET`.
- No single point of failure for auth verification.

### Database per Service
- Each service has its own PostgreSQL database (3 total).
- No cross-service foreign keys — data integrity is eventual.
- Services store only IDs for cross-service references.

### API Gateway
- Single entry point for all clients at port 5000.
- Reverse-proxies HTTP requests to the correct service.
- Proxies WebSocket connections to notification service.
- Aggregated health check at `GET /health`.

See `backend/README.md` for full API endpoint documentation.
