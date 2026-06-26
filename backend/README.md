# 🗨️ Discussion Forum – Microservice Backend

A **3-service** microservice architecture for a discussion forum, built with
**FastAPI**, **PostgreSQL**, **RabbitMQ**, and **Docker**.

---

## 📐 Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                     API Gateway (:5000)                       │
│  Routes every request to the right service                   │
│  Proxies WebSocket connections for real-time notifications   │
└────────┬────────────────┬─────────────────┬──────────────────┘
         │                │                 │
   ┌─────▼─────┐  ┌──────▼──────┐  ┌───────▼───────┐
   │   Auth     │  │  Community  │  │ Notification  │
   │  Service   │  │   Service   │  │   Service     │
   │  (:5001)   │  │   (:5002)   │  │   (:5003)     │
   └─────┬──────┘  └──────┬──────┘  └───────┬───────┘
         │                │                  │
   ┌─────▼──────┐  ┌──────▼──────┐  ┌───────▼───────┐
   │  auth_db   │  │ community_db│  │notification_db│
   │ (Postgres) │  │  (Postgres) │  │  (Postgres)   │
   └────────────┘  └─────────────┘  └───────────────┘
                         │                  │
                         └──────┬───────────┘
                          ┌─────▼─────┐
                          │ RabbitMQ  │
                          │ (Events)  │
                          └───────────┘
```

### Services

| Service | Port | Database | Responsibility |
|---------|------|----------|----------------|
| **Auth Service** | 5001 | `auth_db` | Registration, login, JWT tokens, user CRUD, roles |
| **Community Service** | 5002 | `community_db` | Communities, threads, comments, likes |
| **Notification Service** | 5003 | `notification_db` | Real-time notifications via WebSocket + RabbitMQ |
| **API Gateway** | 5000 | — | Reverse proxy, CORS, WebSocket proxy |

---

## 🚀 Quick Start

### Prerequisites
- [Docker](https://docs.docker.com/get-docker/) & Docker Compose

### Run everything

```bash
cd backend
docker-compose up --build
```

This starts:
- 3 PostgreSQL databases
- 1 RabbitMQ broker (management UI at http://localhost:15672)
- 3 microservices
- 1 API gateway

### API is available at

```
http://localhost:5000
```

---

## 📡 API Endpoints

All requests go through the gateway at `http://localhost:5000`.

### Auth & Users (`/api/auth`, `/api/users`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | No | Register a new user |
| POST | `/api/auth/login` | No | Login, returns JWT |
| POST | `/api/auth/password-reset` | Yes | Reset password |
| GET | `/api/auth/me` | Yes | Get current user |
| GET | `/api/users/user/{id}` | No | Get user by ID |
| PUT | `/api/users/user/{id}` | Yes | Update user profile |
| DELETE | `/api/users/user/{id}` | Yes | Delete user |
| GET | `/api/users/search?q=` | No | Search users |
| GET | `/api/users/all` | Admin | Get all users |
| PUT | `/api/users/{id}/role` | Admin | Change user role |
| POST | `/api/users/batch` | No | Batch get users |
| GET | `/api/users/stats` | Yes | Get user stats |

### Communities (`/api/communities`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/communities/` | Yes | Create community |
| GET | `/api/communities/` | No | List all communities |
| GET | `/api/communities/{id}` | No | Get community |
| PUT | `/api/communities/{id}` | Yes | Update community |
| DELETE | `/api/communities/{id}` | Yes | Delete community |
| POST | `/api/communities/{id}/join` | Yes | Join community |
| DELETE | `/api/communities/{id}/leave` | Yes | Leave community |
| GET | `/api/communities/{id}/members` | No | List members |
| GET | `/api/communities/{id}/is-member` | Yes | Check membership |
| GET | `/api/communities/search?q=` | No | Search communities |

### Threads (`/api/threads`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/threads/` | Yes | Create thread |
| GET | `/api/threads/` | No | List all threads |
| GET | `/api/threads/{id}` | No | Get thread |
| PUT | `/api/threads/{id}` | Yes | Update thread |
| DELETE | `/api/threads/{id}` | Yes | Delete thread |
| GET | `/api/threads/search?q=` | No | Search threads |
| GET | `/api/threads/community/{id}` | No | Threads by community |
| GET | `/api/threads/user/{id}` | No | Threads by user |
| GET | `/api/threads/feed/joined` | Yes | Feed from joined communities |

### Comments (`/api/comments`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/comments/` | Yes | Create comment |
| GET | `/api/comments/thread/{id}` | No | Get comments for thread |
| PUT | `/api/comments/{id}` | Yes | Update comment |
| DELETE | `/api/comments/{id}` | Yes | Delete comment |
| GET | `/api/comments/thread/{id}/count` | No | Comment count |
| GET | `/api/comments/user/{id}/count` | No | User comment count |

### Likes (`/api/likes`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/likes/thread/{id}/toggle` | Yes | Toggle thread like |
| POST | `/api/likes/comment/{id}/toggle` | Yes | Toggle comment like |
| GET | `/api/likes/thread/{id}/info` | Opt | Thread like info |
| GET | `/api/likes/comment/{id}/info` | Opt | Comment like info |
| GET | `/api/likes/thread/{id}/users` | No | Users who liked |

### Notifications (`/api/notifications`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/notifications/all` | Yes | Get all notifications |
| GET | `/api/notifications/unread` | Yes | Get unread only |
| GET | `/api/notifications/unread-count` | Yes | Unread count |
| PUT | `/api/notifications/{id}/read` | Yes | Mark as read |
| PUT | `/api/notifications/read-all` | Yes | Mark all as read |
| DELETE | `/api/notifications/{id}` | Yes | Delete notification |
| DELETE | `/api/notifications/clear-all` | Yes | Clear all |

### WebSocket (Real-time Notifications)
```
ws://localhost:5000/ws?token=<jwt_token>
```

### Health Check
```
GET http://localhost:5000/health
```

---

## 🐇 Event Flow (RabbitMQ)

The **Community Service** publishes events to a RabbitMQ topic exchange
(`forum_events`). The **Notification Service** consumes them and:
1. Creates a `Notification` row in the database
2. Pushes a real-time message to the user via WebSocket

| Event | Trigger | Who Gets Notified |
|-------|---------|-------------------|
| `thread.created` | New thread posted | All community members |
| `thread.deleted` | Thread removed | Thread author |
| `comment.created` | New comment | Thread author + mentioned users |
| `comment.deleted` | Comment removed | Comment author |
| `like.thread.toggled` | Thread liked | Thread author |
| `like.comment.toggled` | Comment liked | Comment author |

---

## 🗂️ Project Structure

```
backend/
├── docker-compose.yml
├── .env.example
├── gateway/
│   ├── Dockerfile
│   ├── requirements.txt
│   └── app/
│       ├── __init__.py
│       ├── config.py          # Service URL mappings
│       └── main.py            # Reverse proxy + WS proxy + health
├── services/
│   ├── auth_service/
│   │   ├── Dockerfile
│   │   ├── requirements.txt
│   │   └── app/
│   │       ├── config.py
│   │       ├── database.py
│   │       ├── dependencies.py  # JWT, password hashing
│   │       ├── main.py
│   │       ├── models/user.py
│   │       ├── schemas/user.py
│   │       ├── services/auth.py
│   │       └── routes/auth.py
│   ├── community_service/
│   │   ├── Dockerfile
│   │   ├── requirements.txt
│   │   └── app/
│   │       ├── config.py
│   │       ├── database.py
│   │       ├── dependencies.py
│   │       ├── main.py
│   │       ├── models/
│   │       │   ├── community.py
│   │       │   ├── thread.py
│   │       │   ├── comment.py
│   │       │   └── like.py
│   │       ├── schemas/
│   │       │   ├── community.py
│   │       │   ├── thread.py
│   │       │   ├── comment.py
│   │       │   └── like.py
│   │       ├── services/
│   │       │   ├── auth_client.py
│   │       │   └── events.py
│   │       └── routes/
│   │           ├── communities.py
│   │           ├── threads.py
│   │           ├── comments.py
│   │           └── likes.py
│   └── notification_service/
│       ├── Dockerfile
│       ├── requirements.txt
│       └── app/
│           ├── config.py
│           ├── database.py
│           ├── dependencies.py
│           ├── main.py
│           ├── models/notification.py
│           ├── schemas/notification.py
│           ├── services/
│           │   ├── auth_client.py
│           │   ├── websocket_manager.py
│           │   ├── event_handlers.py
│           │   └── events.py (RabbitMQ consumer)
│           └── routes/notifications.py
└── shared/
    ├── __init__.py
    ├── database.py
    └── events.py
```

---

## 🔐 Authentication

- JWT-based stateless authentication
- Token includes: `id`, `username`, `email`, `role`
- Secret: configurable via `JWT_SECRET` env variable
- Expiry: 15 days (configurable)
- Roles: `user`, `moderator`, `admin`

---

## 🛑 Stopping

```bash
docker-compose down          # Stop containers
docker-compose down -v       # Stop + remove volumes (deletes all data)
```
