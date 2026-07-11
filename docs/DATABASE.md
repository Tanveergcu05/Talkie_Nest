# Database Schema

TalkieNest PostgreSQL 16 use karta hai persistent storage ke liye. Redis 7 real-time state (queues, presence) ke liye.

---

## PostgreSQL Tables

### `users`

Registered users.

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| `id` | UUID | `gen_random_uuid()` | Primary key |
| `user_id` | VARCHAR(32) | — | Unique Talkie ID (e.g. `TN-48291X`) |
| `display_name` | VARCHAR(100) | — | Login name |
| `gender` | VARCHAR(32) | — | Optional |
| `age` | INTEGER | — | Optional |
| `interests` | JSONB | `[]` | Array of interest strings |
| `password_hash` | VARCHAR(255) | — | scrypt `salt:hash` format |
| `coins_balance` | INTEGER | `1000` | Wallet balance |
| `has_purchased_coins` | BOOLEAN | `false` | Ever purchased coins |
| `is_flagged` | BOOLEAN | `false` | 3+ reports in 24h |
| `is_verified` | BOOLEAN | `false` | Identity verified |
| `verification_phone` | VARCHAR(32) | — | Submitted phone |
| `verification_id_card` | VARCHAR(64) | — | ID card reference |
| `verification_selfie` | TEXT | — | Selfie base64 |
| `avatar_uri` | TEXT | — | Avatar from selfie |
| `created_at` | TIMESTAMPTZ | `NOW()` | Registration time |

**Indexes:** `idx_users_display_name` on `display_name`

---

### `chats`

Chat sessions / rooms.

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| `id` | UUID | `gen_random_uuid()` | Primary key |
| `room_id` | VARCHAR(64) | — | Unique room identifier |
| `user_a_id` | UUID | — | FK → `users.id` |
| `user_b_id` | UUID | — | FK → `users.id` (nullable for AI) |
| `is_locked` | BOOLEAN | `false` | Safe Zone active |
| `mode` | VARCHAR(16) | `'p2p'` | `p2p` or `ai_test` |
| `expires_at` | TIMESTAMPTZ | — | Null when locked |
| `user_a_agreed` | BOOLEAN | `false` | User A agreed to continue |
| `user_b_agreed` | BOOLEAN | `false` | User B agreed to continue |
| `created_at` | TIMESTAMPTZ | `NOW()` | Session start |

**Indexes:** `idx_chats_room_id` on `room_id`

---

### `messages`

Chat messages.

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| `id` | UUID | `gen_random_uuid()` | Primary key |
| `chat_id` | UUID | — | FK → `chats.id` |
| `sender_id` | UUID | — | FK → `users.id` (null for AI) |
| `content_type` | VARCHAR(16) | `'text'` | `text` or `image` |
| `body` | TEXT | — | Message content |
| `is_view_once` | BOOLEAN | `false` | View-once media |
| `is_deleted` | BOOLEAN | `false` | Soft delete flag |
| `deleted_for` | VARCHAR(16) | — | `me`, `everyone`, `viewed` |
| `read_at` | TIMESTAMPTZ | — | Read timestamp |
| `created_at` | TIMESTAMPTZ | `NOW()` | Send time |

**Indexes:** `idx_messages_chat_id` on `chat_id`

---

### `reports`

User reports.

| Column | Type | Notes |
|--------|------|-------|
| `id` | UUID | Primary key |
| `reporter_id` | UUID | FK → `users.id` |
| `reported_user_id` | UUID | FK → `users.id` |
| `chat_id` | UUID | FK → `chats.id` |
| `reason` | TEXT | Report reason |
| `created_at` | TIMESTAMPTZ | Report time |

---

### `match_cooldowns`

Skip ke baad same pair ko dobara match hone se rokna.

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| `user_a_id` | UUID | — | FK → `users.id` (composite PK) |
| `user_b_id` | UUID | — | FK → `users.id` (composite PK) |
| `rounds_left` | INTEGER | `3` | Remaining cooldown rounds |

---

### `coin_transactions`

Coin wallet history.

| Column | Type | Notes |
|--------|------|-------|
| `id` | UUID | Primary key |
| `user_id` | UUID | FK → `users.id` |
| `amount` | INTEGER | Positive or negative |
| `type` | VARCHAR(32) | `welcome`, `purchase`, `spend`, `bonus` |
| `description` | TEXT | Human-readable description |
| `created_at` | TIMESTAMPTZ | Transaction time |

**Indexes:** `idx_coin_transactions_user_id` on `user_id`

---

## Migrations

Migrations `server/db/migrations/` mein hain, alphabetically run hote hain:

| File | Changes |
|------|---------|
| `001_initial.sql` | `users`, `chats`, `messages`, `reports`, `match_cooldowns` |
| `002_coins_welcome.sql` | `coin_transactions`, `has_purchased_coins`, default balance 1000 |
| `003_password.sql` | Password-related schema updates |
| `003_verification.sql` | Verification columns (`is_verified`, phone, ID, selfie, avatar) |
| `004_product_ready.sql` | Production-readiness schema updates |
| `005_push_token.sql` | `push_token`, `push_enabled` columns + partial index |

Run migrations:
```bash
npm run db:migrate
```

---

## Redis Keys

| Key Pattern | Type | Purpose |
|-------------|------|---------|
| `match:queue:all` | List/Set | Users waiting for match |
| `online:users` | Set | Currently online user IDs |
| `socket:{userId}` | String | Socket.io socket ID mapping |
| `user:busy:{userId}` | String | User busy flag (in chat) |
| `room:{roomId}` | Hash | Room metadata |
| `cooldown:{userA}:{userB}` | String | Skip cooldown between pair |
| `match:result:{userId}` | String | Pending match result delivery |

---

## In-Memory Store

Jab PostgreSQL ya Redis unavailable ho, `server/store/memory.ts` full fallback provide karta hai:

- Users, chats, messages, reports, cooldowns — sab in-memory Maps
- Welcome bonus unlock/claim fully supported
- Data server restart par wipe hota hai

**Note:** PostgreSQL mode mein welcome bonus unlock/claim partially stubbed hai — memory store mode mein fully functional.

---

## Entity Relationships

```
users ──┬── chats (user_a_id, user_b_id)
        ├── messages (sender_id)
        ├── reports (reporter_id, reported_user_id)
        ├── match_cooldowns (user_a_id, user_b_id)
        └── coin_transactions (user_id)

chats ──┬── messages (chat_id)
        └── reports (chat_id)
```
