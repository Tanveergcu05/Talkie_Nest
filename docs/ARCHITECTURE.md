# Architecture

## System Overview

```
┌─────────────────────────────────────────────────────────────┐
│                        Clients                               │
│  ┌──────────────────┐    ┌──────────────────────────────┐   │
│  │  Mobile App      │    │  Web Prototype (src/)        │   │
│  │  Expo RN 0.86    │    │  Vite + React (mock only)    │   │
│  └────────┬─────────┘    └──────────────────────────────┘   │
│           │ REST + WebSocket                                 │
└───────────┼─────────────────────────────────────────────────┘
            │
┌───────────▼─────────────────────────────────────────────────┐
│                    Node.js Server                            │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────────────┐  │
│  │  Express    │  │  Socket.io   │  │  Vite (dev only)   │  │
│  │  REST /api  │  │  Real-time   │  │  HMR middleware    │  │
│  └──────┬──────┘  └──────┬───────┘  └────────────────────┘  │
│         │                │                                   │
│  ┌──────▼────────────────▼──────────────────────────────────┐│
│  │                    Services Layer                         ││
│  │  authService │ matchService │ chatService │ coinService   ││
│  │  verificationService │ aiFallbackService                 ││
│  └──────┬───────────────────────────────────────────────────┘│
│         │                                                    │
│  ┌──────▼──────────┐         ┌────────────────────────────┐  │
│  │  PostgreSQL 16  │         │  Redis 7                   │  │
│  │  Persistent data│         │  Queues, presence, rooms   │  │
│  └─────────────────┘         └────────────────────────────┘  │
│                                                              │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │  In-Memory Store (fallback when DB/Redis unavailable)    │ │
│  └─────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

## Entry Points

| File | Role |
|------|------|
| `server.ts` | Root entry → `server/index.ts` |
| `server/index.ts` | Express app, Socket.io, Vite middleware bootstrap |
| `mobile/index.ts` | Expo entry → `App.tsx` → `src/App.tsx` |
| `src/main.tsx` | Web prototype entry |

## Backend Modules

### `server/config/`
- `env.ts` — Environment variables load aur parse

### `server/db/`
- `pool.ts` — PostgreSQL connection pool
- `migrate.ts` — SQL migration runner
- `migrations/` — `001_initial.sql` through `003_*.sql`

### `server/redis/`
- `client.ts` — Redis client + key naming helpers

### `server/routes/`
| Route File | Prefix | Purpose |
|------------|--------|---------|
| `auth.ts` | `/api/auth` | Register, login, profile, verification |
| `match.ts` | `/api/match` | Queue, online count, AI fallback, reconnect |
| `coins.ts` | `/api/coins` | Balance, purchases, welcome bonus, image send |
| `chat.ts` | `/api/chat` | Reports, legacy AI respond endpoint |

### `server/services/`
| Service | Responsibility |
|---------|----------------|
| `authService.ts` | User registration, login, password hashing (scrypt) |
| `matchService.ts` | Match queue, pairing, presence, cooldowns, reconnect |
| `chatService.ts` | Messages, decisions (agree/skip), wipe, reports |
| `coinService.ts` | Wallet balance, transactions, gifts, deductions |
| `verificationService.ts` | Identity verification, public profiles |
| `aiFallbackService.ts` | Google Gemini + simulated bilingual replies |

### `server/sockets/`
- `index.ts` — Socket.io event handlers (chat, matching, timer)
- `io.ts` — Shared Socket.io instance registry

### `server/middleware/`
- `auth.ts` — JWT Bearer token verification
- `rateLimit.ts` — Auth routes: 60 req/min per IP

### `server/store/`
- `memory.ts` — Full in-memory fallback store for development

## Storage Strategy

Startup par `initStorage()` PostgreSQL aur Redis connect karta hai:

```
PostgreSQL OK + Redis OK  →  Full production mode
Either fails              →  In-memory store (dev fallback)
```

In-memory mode mein:
- Data server restart par wipe hota hai
- Welcome bonus unlock/claim fully supported
- Match queue, presence, cooldowns sab memory mein

## Real-Time Architecture

### Match Queue Flow

```
User A joins queue ──┐
                     ├──► Redis queue ──► Pair found ──► match_found event
User B joins queue ──┘         │
                               └──► Timeout (~5s) ──► AI fallback
```

### Chat Room Lifecycle

```
match_found
    │
    ▼
join_room ──► timer_tick (90s countdown)
    │              │
    │              ├──► Both agree ──► session_locked (Safe Zone)
    │              │
    │              ├──► Skip ──► session_wiped + cooldown
    │              │
    │              └──► Timeout ──► session_wiped
    │
    ▼
send_message / send_gift / typing / delete_message
```

### Timer System

- Server-side countdown per room (`MATCH_WINDOW_SECONDS`, default 90)
- `timer_tick` events har second emit hote hain
- Safe Zone lock hone par timer pause
- Timeout par `session_wiped` with reason `timeout`

## Authentication

```
Register/Login (REST)
  → Password validated (8–12 chars, letters + digits)
  → Talkie ID validated (3–32 chars, alphanumeric + - _)
  → scrypt hash with random salt
  → JWT signed: { id, userId, displayName }
  → Mobile: token stored in expo-secure-store

HTTP requests: Authorization: Bearer <token>
Socket.io: auth.token in handshake
```

## AI Integration

| Mode | Trigger | Provider |
|------|---------|----------|
| AI fallback match | Queue timeout, no real users | `aiFallbackService` |
| In-chat AI replies | AI mode chat (`ai_test`) | Gemini or simulated |
| Legacy endpoint | `POST /api/chat/respond` | Gemini |

Gemini model: `gemini-2.0-flash`. API key missing ho to simulated Roman Urdu/English replies.

## Mobile Architecture

```
src/App.tsx (navigation + socket lifecycle)
    │
    ├── components/
    │   ├── AuthScreens.tsx      Welcome, Login, Signup
    │   ├── ExploreScreen.tsx    Main hub (tabs)
    │   ├── SearchingScreen.tsx  Match queue UI
    │   ├── ChatScreen.tsx       Full chat experience
    │   ├── CoinsScreen.tsx      Wallet
    │   └── chat/*               Chat subcomponents
    │
    └── services/
        ├── apiClient.ts         Authenticated fetch + host probing
        ├── socketService.ts     Socket.io lifecycle
        ├── authApi.ts           Auth endpoints
        ├── matchApi.ts          Match endpoints
        ├── coinsApi.ts          Coins endpoints
        ├── chatApi.ts           Chat/report endpoints
        ├── chatHistoryService.ts Local session persistence
        └── streakService.ts     Daily visit streak (client-only)
```

## Security Features

| Feature | Implementation |
|---------|----------------|
| Password hashing | scrypt with per-user salt |
| JWT auth | Bearer token, configurable expiry |
| Rate limiting | 60 req/min on auth routes |
| Digit blocking | Server rejects messages with numbers |
| Ephemeral sessions | Skip/timeout wipes chat |
| View-once media | Server tracks open state |
| Report flagging | 3 unique reporters in 24h → `is_flagged` |
| Secure token storage | expo-secure-store on mobile |
