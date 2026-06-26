# ER Diagrams — BlogIT Discussion Forum

> **What is an ER Diagram?**  
> ER (Entity-Relationship) Diagram shows database tables (entities),
> their columns (attributes), and how they relate to each other.
> Each microservice has its **own separate database** — no direct foreign keys
> across databases. Cross-service references use plain integer IDs.

**Schema source:** SQLAlchemy models in `auth_service`, `community_service`, and `notification_service`. Only `community_members.communityId` is declared as a real `ForeignKey` in code; other same-DB links are **logical** references (integer columns + indexes).

---

## Overview — All 3 Databases

```
┌─────────────────────────────────────────────────────────────────────┐
│                        BlogIT Databases                             │
│                                                                     │
│  ┌──────────┐  ┌──────────────────────────────────┐  ┌────────────────┐ │
│  │ auth_db  │  │         community_db             │  │ notification_db │ │
│  │          │  │                                  │  │                 │ │
│  │ [users]  │  │ [communities] [community_members]  │  │ [notifications] │ │
│  │          │  │ [threads] [comments] [likes]       │  │                 │ │
│  └──────────┘  └──────────────────────────────────┘  └────────────────┘ │
│                                                                     │
│  ──ref──►  means "references by ID, NOT a real foreign key"         │
│            (because the referenced table is in another database)    │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 1. auth_db — Users Table

```mermaid
erDiagram
    USERS {
        int id PK "Auto-increment primary key"
        string username UK "Unique, not null, indexed"
        string email UK "Unique, not null"
        string password "Bcrypt hashed, not null"
        string role "Default: 'member' (member|moderator|admin)"
        text bio "Default: empty string"
        string profilePic "Default: empty string"
        datetime createdAt "Auto-set on creation"
        datetime updatedAt "Auto-set on update"
    }
```

### Column Details

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| `id` | Integer | PK, auto-increment | |
| `username` | String | Unique, Not Null, Indexed | Used for @mentions (model uses `String` without length) |
| `email` | String | Unique, Not Null | Used for login |
| `password` | String | Not Null | Bcrypt hash |
| `role` | String | Default: `"member"`, Not Null | `member`, `moderator`, `admin` |
| `bio` | Text | Default: `""` | User biography |
| `profilePic` | String | Default: `""` | Avatar URL |
| `createdAt` | DateTime(timezone) | `server_default=now()` | From model |
| `updatedAt` | DateTime(timezone) | `onupdate=now()` | From model |

---

## 2. community_db — 5 Tables

### 2.1 Communities Table

```mermaid
erDiagram
    COMMUNITIES {
        int id PK "Auto-increment"
        string name UK "Unique, e.g. 'python'"
        string displayName "e.g. 'Python Programming'"
        text description "Community description"
        string avatar "URL"
        string banner "URL"
        text rules "Community rules"
        int creatorId "nullable, ref → users.id"
        datetime createdAt ""
        datetime updatedAt ""
    }
```

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| `id` | Integer | PK | |
| `name` | String | Unique, Not Null, Indexed | URL-friendly slug |
| `displayName` | String | Not Null | Human-readable name |
| `description` | Text | Default: `""` | |
| `avatar` | String | Default: `""` | |
| `banner` | String | Default: `""` | |
| `rules` | Text | Default: `""` | |
| `creatorId` | Integer | **Nullable** | References `auth_db.users.id` (by ID only) |
| `createdAt` | DateTime(timezone) | `server_default` | |
| `updatedAt` | DateTime(timezone) | `onupdate` | |

### 2.2 Community Members Table

```mermaid
erDiagram
    COMMUNITY_MEMBERS {
        int id PK ""
        int communityId FK "→ communities.id"
        int userId "ref → users.id"
        string role "admin|moderator|member"
        datetime joinedAt ""
    }

    COMMUNITIES ||--o{ COMMUNITY_MEMBERS : "has members"
```

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| `id` | Integer | PK | |
| `communityId` | Integer | FK → communities.id, Not Null | Real foreign key (same DB) |
| `userId` | Integer | Not Null | References `auth_db.users.id` (by ID) |
| `role` | String | Default: `"member"`, Not Null | `admin`, `moderator`, `member` (community-scoped) |
| `joinedAt` | DateTime(timezone) | `server_default` | |

**Unique Constraint:** `uq_user_community` on `(userId, communityId)` — a user can only join a community once.

### 2.3 Threads Table

```mermaid
erDiagram
    THREADS {
        int id PK ""
        string title "Not null"
        text content "default empty"
        text photo "nullable, long text / images"
        array tags "ARRAY(String), default []"
        int userId "ref → users.id"
        int communityId "ref → communities.id (no ORM FK)"
        datetime createdAt ""
        datetime updatedAt ""
    }

    COMMUNITIES ||--o{ THREADS : "contains"
```

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| `id` | Integer | PK | |
| `title` | String | Not Null | |
| `content` | Text | Default: `""` | Body text |
| `photo` | Text | Nullable | Stored as `TEXT` in PostgreSQL (see community `main.py` migration) |
| `tags` | ARRAY(String) | Default: `[]` | PostgreSQL array |
| `userId` | Integer | Not Null, Indexed | References `auth_db.users.id` (by ID) |
| `communityId` | Integer | Not Null, Indexed | Logical ref to `communities.id` — **no** `ForeignKey` in ORM |
| `createdAt` | DateTime(timezone) | `server_default` | |
| `updatedAt` | DateTime(timezone) | `onupdate` | |

### 2.4 Comments Table

```mermaid
erDiagram
    COMMENTS {
        int id PK ""
        text content "Not null"
        int userId "ref → users.id"
        int threadId "ref → threads.id (no ORM FK)"
        int parentId "nullable, self-ref (no ORM FK)"
        datetime createdAt ""
        datetime updatedAt ""
    }

    COMMENTS ||--o{ COMMENTS : "replies to"
```

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| `id` | Integer | PK | |
| `content` | Text | Not Null | May contain @mentions |
| `userId` | Integer | Not Null, Indexed | References `auth_db.users.id` (by ID) |
| `threadId` | Integer | Not Null, Indexed | Logical ref to `threads.id` — **no** `ForeignKey` in ORM |
| `parentId` | Integer | Nullable, Indexed | Logical self-reference for nested replies — **no** `ForeignKey` in ORM |
| `createdAt` | DateTime(timezone) | `server_default` | |
| `updatedAt` | DateTime(timezone) | `onupdate` | |

**Static method:** `extract_mentions` — regex `@(\w+)`, deduplicated case-insensitively in model.

### 2.5 Likes Table

```mermaid
erDiagram
    LIKES {
        int id PK ""
        int userId "ref → users.id"
        int threadId "nullable, ref → threads.id"
        int commentId "nullable, ref → comments.id"
        datetime createdAt ""
    }
```

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| `id` | Integer | PK | |
| `userId` | Integer | Not Null | References `auth_db.users.id` (by ID) |
| `threadId` | Integer | Nullable, Indexed | Logical ref to `threads.id` — set for thread likes |
| `commentId` | Integer | Nullable, Indexed | Logical ref to `comments.id` — set for comment likes |
| `createdAt` | DateTime(timezone) | `server_default` | |

**Unique Constraints:**
- `uq_user_thread_like`: `(userId, threadId)` — one like per user per thread
- `uq_user_comment_like`: `(userId, commentId)` — one like per user per comment

**Rule:** Exactly one of `threadId` or `commentId` should be set (not both).

---

## 3. notification_db — Notifications Table

The `communityId` column is created by the ORM and, on existing deployments, ensured via `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` in `notification_service` `main.py`.

```mermaid
erDiagram
    NOTIFICATIONS {
        int id PK ""
        int userId "ref → users.id (indexed)"
        int fromUserId "ref → users.id (nullable)"
        string type "see notification types below"
        text message "Human-readable message"
        boolean read "Default: false"
        int threadId "nullable"
        int commentId "nullable"
        int communityId "nullable"
        datetime createdAt ""
    }
```

| Column | Type | Constraints | Notes |
|--------|------|------------|-------|
| `id` | Integer | PK | |
| `userId` | Integer | Not Null, Indexed | Who receives the notification |
| `fromUserId` | Integer | Nullable | Who triggered it |
| `type` | String(50) | Not Null | Event type identifier |
| `message` | Text | Not Null | e.g. "john liked your thread" |
| `read` | Boolean | Default: `false` | Read/unread status |
| `threadId` | Integer | Nullable | Related thread |
| `commentId` | Integer | Nullable | Related comment |
| `communityId` | Integer | Nullable | Related community |
| `createdAt` | DateTime | Default UTC `datetime.now(timezone.utc)` | Notification model (no timezone column type in ORM) |

### Notification `type` values (persisted in DB)

Values written by `notification_service` `event_handlers.py` when inserting rows:

| Type | Meaning |
|------|---------|
| `thread_created` | New thread in a community (members except author) |
| `thread_deleted` | User’s thread was removed by someone else |
| `user_mentioned` | User was @mentioned in a comment (highest priority vs other comment alerts) |
| `comment_reply` | Someone replied to this user’s comment |
| `post_reply` | Reply/comment on this user’s thread (wording varies by top-level vs nested) |
| `comment_deleted` | User’s comment was removed by someone else |
| `like_thread` | Someone liked this user’s thread (`action == liked`) |
| `like_comment` | Someone liked this user’s comment (`action == liked`) |

**Note:** WebSocket-only payloads (not necessarily stored as these `type` values) include `new_thread`, `new_comment`, `like_update`, `comment_like_update`, and broadcast `thread_deleted` / `comment_deleted` for live UI — see notification service realtime handlers.

---

## 4. Cross-Service ID Reference Map

Since each service has its own database, cross-references are **by ID only**.
They are resolved at runtime via HTTP calls.

```
┌─────────────────────────────────────────────────────────────────┐
│                  Cross-Service References                        │
│                                                                 │
│  community_db.communities.creatorId  ──ref──►  auth_db.users.id │
│  community_db.community_members.userId ──ref──► auth_db.users.id│
│  community_db.threads.userId         ──ref──►  auth_db.users.id │
│  community_db.comments.userId        ──ref──►  auth_db.users.id │
│  community_db.likes.userId           ──ref──►  auth_db.users.id │
│  notification_db.notifications.userId ──ref──► auth_db.users.id │
│  notification_db.notifications.fromUserId ─ref─► auth_db.users.id│
│                                                                 │
│  Within community_db:                                             │
│  community_members.communityId → communities.id (ORM ForeignKey)  │
│  threads.communityId, comments.threadId, comments.parentId,       │
│  likes.threadId, likes.commentId → logical refs only in ORM       │
└─────────────────────────────────────────────────────────────────┘
```

---

## 5. Complete ER Diagram (All Tables)

```mermaid
erDiagram
    %% ── auth_db ──
    USERS {
        int id PK
        string username UK
        string email UK
        string password
        string role
        text bio
        string profilePic
        datetime createdAt
        datetime updatedAt
    }

    %% ── community_db ──
    COMMUNITIES {
        int id PK
        string name UK
        string displayName
        text description
        string avatar
        string banner
        text rules
        int creatorId "nullable ref→users"
        datetime createdAt
        datetime updatedAt
    }

    COMMUNITY_MEMBERS {
        int id PK
        int communityId FK
        int userId "ref→users"
        string role
        datetime joinedAt
    }

    THREADS {
        int id PK
        string title
        text content
        text photo
        array tags
        int userId "ref→users"
        int communityId "logical ref"
        datetime createdAt
        datetime updatedAt
    }

    COMMENTS {
        int id PK
        text content
        int userId "ref→users"
        int threadId "logical ref"
        int parentId "logical self-ref"
        datetime createdAt
        datetime updatedAt
    }

    LIKES {
        int id PK
        int userId "ref→users"
        int threadId "nullable"
        int commentId "nullable"
        datetime createdAt
    }

    %% ── notification_db ──
    NOTIFICATIONS {
        int id PK
        int userId "ref→users"
        int fromUserId "ref→users"
        string type
        text message
        boolean read
        int threadId
        int commentId
        int communityId
        datetime createdAt
    }

    %% ── Relationships (within community_db) ──
    COMMUNITIES ||--o{ COMMUNITY_MEMBERS : "has"
    COMMUNITIES ||--o{ THREADS : "contains"
    THREADS ||--o{ COMMENTS : "has"
    THREADS ||--o{ LIKES : "liked"
    COMMENTS ||--o{ LIKES : "liked"
    COMMENTS ||--o{ COMMENTS : "reply-to"

    %% ── Cross-DB references (by ID, not FK) ──
    USERS ||--o{ COMMUNITIES : "created"
    USERS ||--o{ COMMUNITY_MEMBERS : "joins"
    USERS ||--o{ THREADS : "posts"
    USERS ||--o{ COMMENTS : "writes"
    USERS ||--o{ LIKES : "gives"
    USERS ||--o{ NOTIFICATIONS : "receives"
```
