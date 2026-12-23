# TalkieNest — Complete Technical Documentation

> **Version:** 1.0.0  
> **Last updated:** July 6, 2026  
> **Scope:** Full application — mobile client, backend server, web prototype, infrastructure

---

## Table of Contents

1. [Overview](#1-overview)
2. [Architecture](#2-architecture)
3. [Tech Stack](#3-tech-stack)
4. [Project Structure](#4-project-structure)
5. [Features & User Flows](#5-features--user-flows)
6. [Mobile Application](#6-mobile-application)
7. [Backend Server](#7-backend-server)
8. [REST API Reference](#8-rest-api-reference)
9. [WebSocket / Real-Time Events](#9-websocket--real-time-events)
10. [Authentication & Security](#10-authentication--security)
11. [Database Schema](#11-database-schema)
12. [Coins Economy](#12-coins-economy)
13. [Matching System](#13-matching-system)
14. [Chat System](#14-chat-system)
15. [Configuration & Environment](#15-configuration--environment)
16. [Development Setup](#16-development-setup)
17. [Build & Deployment](#17-build--deployment)
18. [Web Prototype (Legacy UI)](#18-web-prototype-legacy-ui)
19. [Known Limitations & Design Decisions](#19-known-limitations--design-decisions)
20. [Fable 5 Prompting Instructions](#20-fable-5-prompting-instructions)

---

## 1. Overview

**TalkieNest** is an ephemeral anonymous chat and matching application. Users create pseudonymous profiles with custom **Talkie IDs**, get matched with strangers (or AI fallback), and chat under a **90-second countdown timer**. If both users agree to continue, the session enters a **Safe Zone** where the timer pauses and the chat is saved locally.

### Core Value Proposition

| Aspect | Description |
|--------|-------------|
| **Anonymity** | Users interact via Talkie IDs, not real names |
| **Ephemeral** | Unlocked chats auto-delete after 90 seconds or on skip |
| **Safe Zone** | Mutual consent locks the chat and saves it locally |
| **Social economy** | Coins for photos, gifts, and premium actions |
| **Verification** | Optional identity verification badge |

### Client Surfaces

| Surface | Path | Status |
|---------|------|--------|
| **Mobile App** | `mobile/` | Feature-complete — Expo 57 / React Native; needs EAS + Play Console for release |
| **Backend Server** | `server/` | Launch-ready — Express + Socket.IO; needs VPS + `.env.production` |
| **Web Prototype** | `src/` | UI demo only — no real API integration |

---

## 2. Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENTS                                  │
│  ┌──────────────────┐          ┌──────────────────┐               │
│  │  Expo Mobile App │          │  Web Prototype   │               │
│  │  (React Native)  │          │  (React + Vite)  │               │
│  └────────┬─────────┘          └────────┬─────────┘               │
│           │ REST + JWT                   │ UI only (mock)        │
│           │ WebSocket + JWT              │                       │
└───────────┼──────────────────────────────┼───────────────────────┘
            │                              │
            ▼                              ▼
┌─────────────────────────────────────────────────────────────────┐
│              NODE SERVER (port 3000)                             │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐   │
│  │   Express   │  │  Socket.IO  │  │  Vite Dev Middleware    │   │
│  │  /api/*     │  │  Real-time  │  │  (development only)     │   │
│  └──────┬──────┘  └──────┬──────┘  └─────────────────────────┘   │
│         │                │                                       │
│  ┌──────┴────────────────┴──────┐                              │
│  │         Service Layer          │                              │
│  │  auth · match · chat · coins   │                              │
│  │  verification · aiFallback     │                              │
│  └──────────────┬─────────────────┘                              │
└─────────────────┼────────────────────────────────────────────────┘
                  │
     ┌────────────┼────────────┐
     ▼            ▼            ▼
┌─────────┐  ┌─────────┐  ┌──────────────┐
│PostgreSQL│  │  Redis  │  │ In-Memory    │
│  (data)  │  │ (cache) │  │ Fallback     │
└─────────┘  └─────────┘  └──────────────┘
                  │
                  ▼
           ┌─────────────┐
           │ Gemini API  │
           │ (optional)  │
           └─────────────┘
```

### Data Flow Summary

1. **Auth** — Mobile registers/logs in via REST → receives JWT → stored in Expo SecureStore
2. **Socket connect** — JWT passed in `handshake.auth.token`
3. **Matching** — Socket `join_queue` or HTTP `POST /api/match/join` → Redis queue → P2P match or AI fallback
4. **Chat** — Socket events for messages, timer, decisions; REST for image sends (coin deduction)
5. **Persistence** — Locked chats in PostgreSQL; local history in AsyncStorage

---

## 3. Tech Stack

### Backend

| Layer | Technology | Version |
|-------|------------|---------|
| Runtime | Node.js (ESM) | — |
| Framework | Express | 4.21 |
| Real-time | Socket.IO | 4.8 |
| Database | PostgreSQL | 16 |
| Cache / Queues | Redis (ioredis) | 7 |
| Auth | JWT (jsonwebtoken) | 9.0 |
| AI | Google Gemini | gemini-2.0-flash |
| Password hashing | scrypt (Node crypto) | — |
| Rate limiting | express-rate-limit | 7.5 |
| Dev runner | tsx | 4.21 |
| Build | esbuild + Vite | 6.2 / 0.25 |

### Mobile

| Layer | Technology | Version |
|-------|------------|---------|
| Framework | Expo | ~57.0 |
| UI | React Native | 0.86 |
| React | React | 19.2 |
| Icons | lucide-react-native | 1.22 |
| Storage | expo-secure-store, async-storage | — |
| Media | expo-image-picker | ~57 |
| Real-time | socket.io-client | 4.8 |
| Keyboard | react-native-keyboard-controller | 1.21 |
| Animation | react-native-reanimated | 4.5 |
| Language | TypeScript | ~6.0 |

### Web Prototype

| Layer | Technology |
|-------|------------|
| UI | React 19 |
| Build | Vite 6 |
| Styling | Tailwind CSS 4 |
| Animation | Motion |
| Icons | Lucide React |

### Infrastructure

| Service | Image | Port |
|---------|-------|------|
| PostgreSQL | postgres:16-alpine | 5432 |
| Redis | redis:7-alpine | 6379 |

> **Note:** Docker runs **only data services**. The Node server runs on the host.

---

## 4. Project Structure

```
Talkie_Nest/
├── server.ts                 # Server bootstrap entry
├── server/
│   ├── index.ts              # Express app, routes, Vite, Socket.IO setup
│   ├── config/
│   │   └── env.ts            # Environment variable loader
│   ├── db/
│   │   ├── pool.ts           # PostgreSQL connection pool
│   │   ├── migrate.ts        # Migration runner
│   │   └── migrations/       # SQL migration files (001–003)
│   ├── middleware/
│   │   ├── auth.ts           # JWT verify + authMiddleware
│   │   └── rateLimit.ts      # Rate limiters
│   ├── routes/
│   │   ├── auth.ts           # /api/auth/*
│   │   ├── match.ts          # /api/match/*
│   │   ├── coins.ts          # /api/coins/*
│   │   └── chat.ts           # /api/chat/*
│   ├── services/
│   │   ├── authService.ts
│   │   ├── matchService.ts
│   │   ├── chatService.ts
│   │   ├── coinService.ts
│   │   ├── aiFallbackService.ts
│   │   └── verificationService.ts
│   ├── sockets/
│   │   ├── index.ts          # Socket.IO event handlers
│   │   └── io.ts             # IO instance registry
│   ├── store/
│   │   └── memory.ts         # In-memory fallback store
│   ├── redis/
│   │   └── client.ts         # Redis client + key helpers
│   └── utils/
│       ├── password.ts       # scrypt hash/verify
│       ├── passwordPolicy.ts
│       └── ids.ts            # Talkie ID validation
├── mobile/
│   ├── App.tsx               # Re-exports src/App.tsx
│   ├── index.ts              # Expo root registration
│   ├── app.json              # Expo config
│   ├── src/
│   │   ├── App.tsx           # Root navigation state machine
│   │   ├── config.ts         # API host resolution
│   │   ├── serverHost.json   # Baked LAN IP for Wi-Fi dev
│   │   ├── types.ts          # Shared TypeScript types
│   │   ├── theme.ts          # Design tokens
│   │   ├── components/       # Screens + chat subcomponents
│   │   ├── services/         # API clients, socket, storage
│   │   └── utils/            # Validation, constants
│   └── android/              # Native Android project
├── src/                      # Web UI prototype (mock flows)
├── scripts/                  # PowerShell dev helpers (Android/USB)
├── docker-compose.yml        # Postgres + Redis
├── .env.example              # Environment template
└── package.json              # Root scripts + dependencies
```

### Key Entry Points

| File | Purpose |
|------|---------|
| `server.ts` | Calls `startServer()` from `server/index.ts` |
| `server/index.ts` | Creates Express app, mounts routes, sets up Socket.IO |
| `mobile/index.ts` | Registers root component with Expo |
| `mobile/src/App.tsx` | Screen navigation, socket lifecycle, invite modal |
| `src/main.tsx` | Web prototype entry (Vite) |

### NPM Scripts (Root)

| Script | Command | Description |
|--------|---------|-------------|
| `dev` / `server` | `tsx server.ts` | Start backend server |
| `mobile` | `expo start` | Start Expo dev server |
| `app` | concurrently server + mobile | Run both together |
| `phone` | PowerShell `run-phone.ps1` | Full Android native workflow |
| `phone:app` | server + USB Expo | Server + phone over USB |
| `db:migrate` | `tsx server/db/migrate.ts` | Apply SQL migrations |
| `docker:up` | `docker compose up -d` | Start Postgres + Redis |
| `build` | vite + esbuild | Production build → `dist/` |
| `start` | `node dist/server.cjs` | Run production server |

---

## 5. Features & User Flows

### Feature List

| # | Feature | Description |
|---|---------|-------------|
| 1 | **Registration / Login** | Display name, custom Talkie ID, age, gender, interests, password |
| 2 | **Explore Hub** | Tabs: Explore, Profile, Chats; sidebar menu; coin wallet |
| 3 | **Random Matching** | Queue-based P2P matching via Socket.IO with HTTP fallback |
| 4 | **AI Fallback** | If no human match within ~6s, match with simulated AI peer |
| 5 | **Ephemeral Chat** | 90s countdown; digits blocked in messages; skip wipes session |
| 6 | **Safe Zone** | Both users tap CONTINUE → timer pauses, chat persists |
| 7 | **Reconnect** | Resume locked P2P chats from history if peer still online |
| 8 | **Coins Economy** | Welcome bonus, purchase, photo send (50 coins), gifts (min 50) |
| 9 | **Rich Chat** | Photos, view-once media, gifts, themes, message delete, reporting |
| 10 | **Verification** | Phone + ID card + selfie upload → `isVerified` badge |
| 11 | **Presence & Invites** | Online/free counts; chat invites when users are free on Explore |

### Screen Flow

```
WELCOME
   │
   ├──► LOGIN ──────┐
   │                │
   └──► SIGNUP ─────┤
                    ▼
                 EXPLORE ◄──────────────────────────┐
                    │                              │
                    ├──► SEARCHING                 │
                    │       │                      │
                    │       ▼                      │
                    │     CHAT ──► (skip) ────────┤
                    │       │                      │
                    │       └──► Safe Zone ────────┘
                    │              (saved locally)
                    │
                    └──► Resume from Chats tab
```

### App Screen Enum

```typescript
enum AppScreen {
  WELCOME = 'WELCOME',
  LOGIN = 'LOGIN',
  SIGNUP = 'SIGNUP',
  EXPLORE = 'EXPLORE',
  SEARCHING = 'SEARCHING',
  CHAT = 'CHAT',
}
```

### Matching Flow (Detailed)

1. User taps **Start Chatting** on Explore → navigates to `SEARCHING`
2. Client emits `join_queue` via socket (or HTTP `POST /api/match/join`)
3. Server adds user to Redis match queue (`match:queue:all`)
4. If another user is waiting → P2P match created, both receive `match_found`
5. If no match within ~6 seconds → client triggers AI fallback (`POST /api/match/ai-fallback`)
6. On match → both users join room, 90s timer starts
7. Users chat; at timer end → session wiped unless locked
8. **SKIP** → immediate wipe, cooldown applied between pair
9. **CONTINUE** → if both agree → Safe Zone, timer cleared, chat saved

---

## 6. Mobile Application

### Screen Components

| Screen | File | Responsibility |
|--------|------|----------------|
| Welcome / Login / Signup | `AuthScreens.tsx` | Authentication UI, form validation |
| Explore | `ExploreScreen.tsx` | Hub: explore CTA, profile, chat history, coins, verification |
| Searching | `SearchingScreen.tsx` | Match queue UI, socket + HTTP fallback, AI after 6s |
| Chat | `ChatScreen.tsx` | Full chat experience with timer and controls |
| Coins | `CoinsScreen.tsx` | Wallet, transaction history, claim welcome, buy coins |

### Chat Subcomponents

| Component | File | Role |
|-----------|------|------|
| `ChatHeader` | `chat/ChatHeader.tsx` | Peer info, timer display, menu |
| `MessageBubble` | `chat/MessageBubble.tsx` | Text/image/view-once/gift rendering |
| `ChatInputBar` | `chat/ChatInputBar.tsx` | Text input, attachments, icebreakers |
| `ActionControlBar` | `chat/ActionControlBar.tsx` | SKIP / CONTINUE buttons |
| `TopDropdownMenu` | `chat/TopDropdownMenu.tsx` | Report, theme, settings |
| `ChatModals` | `chat/ChatModals.tsx` | View-once, camera, delete, gift, theme modals |
| `ChatSelectionBar` | `chat/ChatSelectionBar.tsx` | Multi-select message delete |
| `ExtensionPromptModal` | `chat/ExtensionPromptModal.tsx` | Timer extension prompts |
| `MessageInfoModal` | `chat/MessageInfoModal.tsx` | Message metadata display |
| `VerificationSection` | `VerificationSection.tsx` | ID/selfie verification form |
| `FriendProfileModal` | `FriendProfileModal.tsx` | View matched user profile |

### Service Layer

| Service | File | Purpose |
|---------|------|---------|
| API Client | `apiClient.ts` | JWT storage (SecureStore), `apiFetch`, host retry |
| Auth API | `authApi.ts` | Register, login, fetchMe |
| Match API | `matchApi.ts` | Match HTTP helpers, reconnect, AI fallback |
| Coins API | `coinsApi.ts` | Wallet, history, image send |
| Verification API | `verificationApi.ts` | Verify + public profile fetch |
| Chat API | `chatApi.ts` | Legacy `/api/chat/respond` for local AI chats |
| Chat History | `chatHistoryService.ts` | AsyncStorage saved Safe Zone sessions |
| Profile Storage | `profileStorage.ts` | Local profile extras (avatar, interests) |
| Socket Service | `socketService.ts` | Socket.IO connection, event helpers |

### API Host Resolution (`config.ts`)

The mobile app probes multiple hosts to find a reachable server:

1. **Baked LAN IP** — from `serverHost.json` (Wi-Fi without USB)
2. **Expo manifest host** — dev client debugger host
3. **localhost / 127.0.0.1** — USB + `adb reverse`

Probe endpoint: `GET /api/match/online-count` (1.2s timeout per host)

### Local Storage

| Key / Store | Technology | Data |
|-------------|------------|------|
| `talkienest_token` | Expo SecureStore | JWT auth token |
| Chat history | AsyncStorage | Safe Zone saved sessions |
| Profile extras | AsyncStorage | Avatar URI, local interests |

### TypeScript Types

```typescript
interface UserProfile {
  id?: string;
  userId?: string;           // Talkie ID
  fullName: string;
  age: number;
  gender: string;
  interests: string[];
  coinsBalance?: number;
  hasPurchasedCoins?: boolean;
  welcomeBonusClaimed?: boolean;
  welcomeBonusUnlocked?: boolean;
  avatarUri?: string;
  isVerified?: boolean;
}

interface MatchedFriend {
  id: string;
  name: string;
  age: number;
  gender: string;
  interests: string[];
  roomId?: string;
  chatId?: string;
  mode?: 'p2p' | 'ai_test';
  isVerified?: boolean;
  avatarUri?: string;
  displayId?: string;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'matched' | 'system';
  text: string;
  timestamp: string;
  type?: 'text' | 'image' | 'view-once';
  viewOnceState?: 'unread' | 'viewed';
  readAt?: string;
}

interface SavedChatSession {
  id: string;
  friendId: string;
  friendName: string;
  friendGender: string;
  friendAge: number;
  interests: string[];
  messages: ChatMessage[];
  savedAt: string;
  roomId?: string;
  isAiChat?: boolean;
}
```

### Expo / Native Config

| Setting | Value |
|---------|-------|
| App name | TalkieNest |
| Package (Android) | `com.talkienest.app` |
| Bundle ID (iOS) | `com.talkienest.app` |
| Cleartext HTTP | Enabled (dev) |
| Keyboard mode | `pan` |

---

## 7. Backend Server

### Server Bootstrap

`server/index.ts` performs:

1. `initStorage()` — connect to Postgres/Redis or fall back to in-memory
2. `runMigrations()` — apply SQL migrations (skipped in memory mode)
3. Create Express app + HTTP server
4. Initialize Socket.IO with CORS `origin: *`
5. Mount REST routes under `/api/*`
6. `setupSockets(io)` — register all socket event handlers
7. Dev: Vite middleware for HMR; Prod: serve static from `dist/`

### Service Layer

| Service | File | Responsibilities |
|---------|------|------------------|
| `authService` | `authService.ts` | Register, login, user lookup, password verify |
| `matchService` | `matchService.ts` | Queue management, P2P matching, presence, cooldowns |
| `chatService` | `chatService.ts` | Messages, chat CRUD, decisions, AI responses |
| `coinService` | `coinService.ts` | Balance, transactions, gifts, image sends |
| `aiFallbackService` | `aiFallbackService.ts` | AI match creation, Gemini integration |
| `verificationService` | `verificationService.ts` | Identity verification submission |

### Dual Storage Mode

The server supports two storage backends:

| Mode | Trigger | Behavior |
|------|---------|----------|
| **PostgreSQL + Redis** | DB/Redis reachable at startup | Full persistence, migrations, welcome bonus in DB |
| **In-Memory** | DB/Redis unreachable | All data in process Maps/Sets; welcome bonus fully works; data lost on restart |

Flag: `useMemoryStore` in `server/store/memory.ts`

---

## 8. REST API Reference

All routes are prefixed with `/api`. Protected routes require `Authorization: Bearer <JWT>`.

### Auth — `/api/auth`

| Method | Path | Auth | Request Body | Response |
|--------|------|------|--------------|----------|
| POST | `/register` | No | `{ displayName, password, age, gender, interests[], customUserId? }` | `{ token, user }` |
| POST | `/login` | No | `{ displayName, password }` | `{ token, user }` |
| GET | `/me` | Yes | — | User profile object |
| POST | `/verify` | Yes | `{ phone, idCard, selfie }` | Verification result |
| GET | `/profile/:userId` | Yes | — | Public profile of another user |

**Rate limit:** 60 requests/minute per IP on auth routes.

### Match — `/api/match`

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/online-count` | No | `{ count, freeCount }` — also used for host probing |
| POST | `/join` | Yes | Join match queue; returns match or `{ status: 'waiting' }` |
| POST | `/cancel` | Yes | Leave match queue |
| POST | `/ai-fallback` | Yes | Force AI match when no human found |
| GET | `/user-status/:userId` | Yes | `{ online }` |
| POST | `/reconnect/:peerId` | Yes | Rejoin locked P2P room with peer |

### Chat — `/api/chat`

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/report` | Yes | Report a user with reason |
| POST | `/respond` | No | Legacy Gemini reply endpoint (backward compat) |

### Coins — `/api/coins`

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/balance` | Yes | `{ balance, hasPurchasedCoins, welcomeBonusClaimed, welcomeBonusUnlocked }` |
| GET | `/history` | Yes | Last 50 coin transactions |
| POST | `/unlock-welcome` | Yes | Unlock welcome bonus (memory store) |
| POST | `/claim-welcome` | Yes | Claim 1,000 welcome coins |
| POST | `/load` | Yes | Simulated coin purchase (default 500 coins) |
| POST | `/send-image` | Yes | Deduct 50 coins, save image message, notify peer via socket |

---

## 9. WebSocket / Real-Time Events

**Server:** `server/sockets/index.ts`  
**Client:** `mobile/src/services/socketService.ts`  
**URL:** Same host as API (`getWsUrl()`), transports: `websocket` + `polling`

### Authentication

JWT passed via:
- `socket.handshake.auth.token`
- Or `Authorization: Bearer <token>` header

Invalid/missing token → connection rejected.

### Client → Server Events

| Event | Payload | Purpose |
|-------|---------|---------|
| `join_queue` | — | Enter match queue |
| `leave_queue` | — | Cancel search |
| `set_busy` | — | Mark user in active chat |
| `set_free` | — | Mark user available for invites |
| `join_room` | `{ roomId }` | Join chat room, load history |
| `send_message` | `{ roomId, text, type? }` | Send text (digits blocked server-side) |
| `typing` | `{ roomId, active }` | Typing indicator |
| `decision` | `{ roomId, decision: 'agree' \| 'skip' }` | Continue or skip session |
| `send_gift` | `{ roomId, amount }` | Transfer coins to peer (min 50) |
| `delete_message` | `{ messageId, scope: 'me' \| 'everyone' }` | Delete message |
| `view_once_opened` | `{ messageId }` | Mark view-once media as read |

### Server → Client Events

| Event | Payload | Purpose |
|-------|---------|---------|
| `match_found` | `MatchResult` | P2P or AI match delivered |
| `queue_waiting` | `{ message }` | Still searching for match |
| `presence_update` | `{ onlineCount, freeCount }` | Online user counts |
| `chat_invite` | `{ message, freeCount }` | Another user available to chat |
| `timer_tick` | `{ secondsLeft }` | Countdown update (default 90s) |
| `chat_history` | `{ messages[] }` | Message history on room join |
| `new_message` | `ChatMessage` | Incoming message from peer |
| `message_ack` | `ChatMessage` | Own message confirmed |
| `typing` | `{ active }` | Peer typing state |
| `session_locked` | `{ text }` | Safe Zone activated |
| `session_wiped` | `{ reason }` | Chat ended (timeout/skip) |
| `peer_continue_request` | `{ message }` | Peer wants to continue |
| `continue_waiting` | `{ message }` | Waiting for peer decision |
| `peer_status` | `{ userId, online }` | Peer online/offline status |
| `gift_sent` | `{ balance, amount }` | Gift sent confirmation |
| `coins_updated` | `{ balance }` | Coin balance update (receiver) |
| `error_message` | `{ error }` | Validation/business error |
| `message_deleted` | `{ messageId, scope }` | Message deletion sync |
| `view_once_opened` | `{ messageId }` | View-once read notification |
| `room_unavailable` | `{ roomId }` | Room not found |

### Timer Logic

- On P2P match: server starts **90-second interval** (`MATCH_WINDOW_SECONDS`)
- Every second: emits `timer_tick` with `secondsLeft`
- At 0: if chat not locked → `wipeChat()`, emit `session_wiped`, free both users
- On mutual **agree**: timer cleared, `is_locked = true`, emit `session_locked`

### Redis Keys

| Key Pattern | Purpose |
|-------------|---------|
| `match:queue:all` | Match queue (list) |
| `online:users` | Online user set |
| `socket:{userId}` | Socket ID mapping |
| `room:{roomId}` | Room metadata cache |
| `cooldown:{a}:{b}` | Post-skip cooldown between pair |
| `match:result:{userId}` | Pending match delivery |

---

## 10. Authentication & Security

### Registration Flow

1. Client collects: `fullName`, `age`, `gender`, `interests`, `password`, optional `customUserId`
2. `POST /api/auth/register`
3. Password validated: 8–12 chars, alphanumeric, must contain letters + digits
4. Talkie ID validated: `^[a-zA-Z0-9_-]{3,32}$`
5. Password hashed with **scrypt** (Node `crypto`)
6. User row inserted (Postgres) or memory store
7. JWT signed: `{ id, userId, displayName }`, expires in 7 days
8. Token stored in Expo SecureStore (`talkienest_token`)

### Login Flow

1. `POST /api/auth/login` with `{ displayName, password }`
2. Lookup by `display_name` (most recent match)
3. scrypt verify → JWT returned
4. Socket connects with `auth: { token }`

### Protected Requests

- **REST:** `Authorization: Bearer <token>` via `authMiddleware`
- **Socket.IO:** token in handshake; rejected if invalid

### Logout

Mobile clears token from SecureStore, disconnects socket, resets to Welcome screen.

### Chat Security Rules

| Rule | Implementation |
|------|----------------|
| **Digits blocked** | Server rejects messages containing any digit (`/\d/.test(text)`) — prevents phone number sharing |
| **Empty messages** | Rejected server-side |
| **Rate limiting** | Auth routes: 60 req/min per IP |
| **Auto-flagging** | User flagged after 3 reports in 24 hours |
| **Post-skip cooldown** | 3 rounds before same pair can match again |

### Password Policy

```
- Length: 8–12 characters
- Characters: alphanumeric only (a-z, A-Z, 0-9)
- Must contain at least one letter AND one digit
```

---

## 11. Database Schema

Migrations in `server/db/migrations/`:

### `001_initial.sql` — Core Tables

#### `users`

| Column | Type | Notes |
|--------|------|-------|
| `id` | UUID PK | `gen_random_uuid()` |
| `user_id` | VARCHAR(32) UNIQUE | Talkie ID |
| `display_name` | VARCHAR(100) | Login name |
| `gender` | VARCHAR(32) | |
| `age` | INTEGER | |
| `interests` | JSONB | Default `[]` |
| `password_hash` | VARCHAR(255) | scrypt hash |
| `coins_balance` | INTEGER | Default 420 (later 1000) |
| `is_flagged` | BOOLEAN | Default false |
| `created_at` | TIMESTAMPTZ | Default NOW() |

#### `chats`

| Column | Type | Notes |
|--------|------|-------|
| `id` | UUID PK | |
| `room_id` | VARCHAR(64) UNIQUE | Socket room identifier |
| `user_a_id` | UUID FK → users | |
| `user_b_id` | UUID FK → users | Null for AI chats |
| `is_locked` | BOOLEAN | Safe Zone flag |
| `mode` | VARCHAR(16) | `'p2p'` or `'ai_test'` |
| `expires_at` | TIMESTAMPTZ | Null when locked |
| `user_a_agreed` | BOOLEAN | Continue vote |
| `user_b_agreed` | BOOLEAN | Continue vote |
| `created_at` | TIMESTAMPTZ | |

#### `messages`

| Column | Type | Notes |
|--------|------|-------|
| `id` | UUID PK | |
| `chat_id` | UUID FK → chats | |
| `sender_id` | UUID FK → users | Null for AI messages |
| `content_type` | VARCHAR(16) | `'text'` or `'image'` |
| `body` | TEXT | Message content |
| `is_view_once` | BOOLEAN | View-once media flag |
| `is_deleted` | BOOLEAN | |
| `deleted_for` | VARCHAR(16) | `'me'` or `'everyone'` |
| `read_at` | TIMESTAMPTZ | View-once read timestamp |
| `created_at` | TIMESTAMPTZ | |

#### `reports`

| Column | Type | Notes |
|--------|------|-------|
| `id` | UUID PK | |
| `reporter_id` | UUID FK → users | |
| `reported_user_id` | UUID FK → users | |
| `chat_id` | UUID FK → chats | |
| `reason` | TEXT | |
| `created_at` | TIMESTAMPTZ | |

#### `match_cooldowns`

| Column | Type | Notes |
|--------|------|-------|
| `user_a_id` | UUID FK (PK) | |
| `user_b_id` | UUID FK (PK) | |
| `rounds_left` | INTEGER | Default 3 |

### `002_coins_welcome.sql`

- `users.coins_balance` default changed to **1000**
- `users.has_purchased_coins` BOOLEAN added
- `coin_transactions` table created

#### `coin_transactions`

| Column | Type | Notes |
|--------|------|-------|
| `id` | UUID PK | |
| `user_id` | UUID FK → users | |
| `amount` | INTEGER | Positive or negative |
| `type` | VARCHAR(32) | `'welcome'`, `'purchase'`, `'spend'`, `'bonus'` |
| `description` | TEXT | |
| `created_at` | TIMESTAMPTZ | |

### `003_verification.sql` + `003_password.sql`

Added to `users`:
- `is_verified` BOOLEAN
- `verification_phone` VARCHAR(32)
- `verification_id_card` VARCHAR(64)
- `verification_selfie` TEXT
- `avatar_uri` TEXT

---

## 12. Coins Economy

### Coin Actions

| Action | Cost / Reward | Endpoint / Event |
|--------|---------------|------------------|
| Welcome bonus | +1,000 coins | `POST /api/coins/claim-welcome` |
| Simulated purchase | +500 coins (default) | `POST /api/coins/load` |
| Send photo | -50 coins | `POST /api/coins/send-image` |
| Send gift | -N coins (min 50) | Socket `send_gift` |
| Receive gift | +N coins | Automatic on gift send |

### Welcome Bonus Flow

1. New user registers → `welcomeBonusUnlocked: false`
2. User taps unlock → `POST /api/coins/unlock-welcome`
3. User claims → `POST /api/coins/claim-welcome` → +1,000 coins
4. Transaction recorded as `type: 'welcome'`

> **Note:** Welcome bonus unlock/claim is fully implemented in **memory mode**. Postgres path may return "not available yet" for claim.

### Gift Transfer (Socket)

1. Sender emits `send_gift` with `{ roomId, amount }`
2. Server validates: P2P chat only, min 50 coins, sufficient balance
3. Deducts from sender, credits receiver
4. Saves `[GIFT] N coins` message in chat
5. Emits `gift_sent` to sender, `coins_updated` to receiver

---

## 13. Matching System

### Queue Mechanics

1. User joins queue via socket `join_queue` or HTTP `POST /api/match/join`
2. Server checks for waiting user in Redis list `match:queue:all`
3. If found → creates chat room, stores match result for both users
4. If not found → user added to queue, `queue_waiting` emitted
5. Client waits ~6s then triggers AI fallback if still waiting

### P2P Match Result

```typescript
interface MatchResult {
  roomId: string;
  chatId: string;
  mode: 'p2p' | 'ai_test';
  peer: {
    id: string;
    name: string;
    age: number;
    gender: string;
    interests: string[];
    isVerified?: boolean;
    avatarUri?: string;
    displayId?: string;
  };
}
```

### AI Fallback

- Triggered when `AI_FALLBACK_ENABLED=true` and no human match found
- Creates chat with `mode: 'ai_test'`, `user_b_id: null`
- AI responses via Gemini API (`gemini-2.0-flash`) or simulated canned replies
- No timer enforcement for AI chats (timer still runs but only one user)

### Cooldown System

- After skip: `match_cooldowns` entry created with `rounds_left: 3`
- Each subsequent match attempt between same pair decrements counter
- Cleared when both users agree to continue (Safe Zone)

### Presence Tracking

| State | Redis Key | Description |
|-------|-----------|-------------|
| Online | `online:users` set | User connected via socket |
| Free | Derived from online − busy | Available for matching/invites |
| Busy | Per-user flag | In active chat |

### Chat Invites

- When user becomes free on Explore, server sends `chat_invite` to other free users
- Throttled: 8 seconds between invites per user
- Not sent while user is in CHAT or SEARCHING screen

---

## 14. Chat System

### Message Types

| Type | `content_type` | Description |
|------|----------------|-------------|
| Text | `text` | Standard text message |
| Image | `image` | Photo sent via coins API (50 coins) |
| View-once | `text` + `is_view_once: true` | Disappears after viewing |
| Gift | `text` with `[GIFT]` prefix | Coin transfer message |
| System | — | Timer, Safe Zone notifications |

### Ephemeral vs Persistent

| State | Behavior |
|-------|----------|
| **Unlocked** (timer running) | Messages in DB; wiped on timeout or skip |
| **Locked** (Safe Zone) | Messages persist in DB; also saved locally in AsyncStorage |
| **AI chat** | Messages in DB until wiped; not reconnectable |

### Safe Zone Activation

1. User A taps CONTINUE → `decision: 'agree'`
2. Server records `user_a_agreed: true`, emits `peer_continue_request` to B
3. User B taps CONTINUE → `decision: 'agree'`
4. Server records `user_b_agreed: true`, sets `is_locked: true`, clears timer
5. Both receive `session_locked`
6. Mobile saves session to AsyncStorage via `chatHistoryService`

### Reconnect Flow

1. User opens saved chat from Chats tab on Explore
2. Client calls `POST /api/match/reconnect/:peerId`
3. Server checks if peer has locked room → returns room info
4. Client joins room via socket `join_room`
5. Server sends `chat_history` + `session_locked`

### Message Deletion

| Scope | Effect |
|-------|--------|
| `me` | Hidden for requesting user only |
| `everyone` | Hidden for both users in room |

### Reporting

`POST /api/chat/report` with `{ reportedUserId, chatId, reason }`
- 3 reports in 24h → user auto-flagged (`is_flagged: true`)

---

## 15. Configuration & Environment

### Environment Variables (`.env.example`)

| Variable | Default | Purpose |
|----------|---------|---------|
| `GEMINI_API_KEY` | (empty) | Gemini AI; empty → simulated replies |
| `APP_URL` | `http://localhost:3000` | Application URL |
| `PORT` | `3000` | Server port |
| `NODE_ENV` | `development` | `development` or `production` |
| `DATABASE_URL` | `postgresql://talkienest:talkienest@localhost:5432/talkienest` | Postgres connection |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection |
| `JWT_SECRET` | `change-me-in-production-...` | JWT signing secret |
| `JWT_EXPIRES_IN` | `7d` | Token TTL |
| `AI_FALLBACK_ENABLED` | `false` | AI chat partner, always labelled as AI. The app does not offer it at the moment |
| `MATCH_WINDOW_SECONDS` | `90` | Chat countdown timer |
| `MATCH_QUEUE_TIMEOUT_SECONDS` | `5` | Queue timeout (defined, lightly used) |
| `RECONNECT_GRACE_SECONDS` | `5` | Reconnect grace period (defined, lightly used) |

### Mobile Host Config (`mobile/src/serverHost.json`)

```json
{
  "host": "192.168.x.x",
  "port": 3000
}
```

Set your PC's LAN IP for Wi-Fi development without USB cable.

---

## 16. Development Setup

### Prerequisites

- Node.js 18+
- Docker Desktop (for Postgres + Redis)
- Android Studio + SDK + NDK 27.1.12297006 (for native Android)
- Expo CLI (via `npx expo`)

### Step-by-Step

```bash
# 1. Clone and install
cd Talkie_Nest
npm install
cd mobile && npm install && cd ..

# 2. Environment
cp .env.example .env
# Edit .env — set JWT_SECRET, optionally GEMINI_API_KEY

# 3. Start data services
npm run docker:up

# 4. Run migrations
npm run db:migrate

# 5. Start server
npm run dev
# Server on http://localhost:3000

# 6. Start mobile (choose one)
npm run mobile          # Expo dev server (Wi-Fi)
npm run phone           # Full Android native build + USB
npm run app             # Server + mobile together
```

### Android USB Development

```bash
npm run phone:setup     # ADB port forwarding
npm run phone:app       # Server + Expo over USB localhost
npm run phone           # Full native build + install
```

Scripts in `scripts/`:
- `run-phone.ps1` — Full Android workflow
- `start-expo-usb.ps1` — Expo over USB
- `setup-adb.ps1` — ADB reverse port 3000
- `finish-sdk.ps1` — SDK setup helper
- `ndk-progress.ps1` — NDK install progress

### Without Docker

Server automatically falls back to in-memory store if Postgres/Redis are unreachable. Good for quick UI testing, but data is lost on restart.

---

## 17. Build & Deployment

### Production Build

```bash
npm run build
# Output:
#   dist/           — Vite client build (static SPA)
#   dist/server.cjs — esbuild server bundle

npm start
# Runs node dist/server.cjs
# Serves static files from dist/, no Vite middleware
```

### Docker Compose (Data Only)

```yaml
services:
  postgres:
    image: postgres:16-alpine
    ports: ["5432:5432"]
    environment:
      POSTGRES_USER: talkienest
      POSTGRES_PASSWORD: talkienest
      POSTGRES_DB: talkienest

  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]
```

### Mobile Production Build

```bash
cd mobile
npx expo run:android    # Native Android APK
npx expo run:ios        # Native iOS build
```

Package: `com.talkienest.app`

### Server Deployment Checklist

- [ ] Set strong `JWT_SECRET`
- [ ] Set `NODE_ENV=production`
- [ ] Configure `DATABASE_URL` and `REDIS_URL`
- [ ] Set `GEMINI_API_KEY` for AI features
- [ ] Run `npm run build && npm start`
- [ ] Use reverse proxy (nginx) for HTTPS
- [ ] Update `mobile/src/serverHost.json` with production API URL

---

## 18. Web Prototype (Legacy UI)

Located in `src/` — a styled React prototype that mirrors the mobile screen flow but uses **local mock matching** with no real API, JWT, or socket integration.

| Screen | File |
|--------|------|
| Welcome | `WelcomeScreen.tsx` |
| Login | `LoginScreen.tsx` |
| Signup | `SignupScreen.tsx` |
| Explore | `ExploreScreen.tsx` |
| Searching | `SearchingScreen.tsx` |
| Chat | `ChatScreen.tsx` |
| Phone frame | `PhoneContainer.tsx` |

Useful for UI/UX demos only. The production client is `mobile/`.

---

## 19. Known Limitations & Design Decisions

| # | Limitation | Details |
|---|-----------|---------|
| 1 | **Dual storage mode** | In-memory fallback lacks full Postgres welcome-bonus flow |
| 2 | **No server containerization** | Only Postgres + Redis in Docker; Node runs on host |
| 3 | **Cleartext HTTP in dev** | `usesCleartextTraffic: true` for Android dev; needs HTTPS in prod |
| 4 | **Simulated coin purchase** | `POST /api/coins/load` adds coins without real payment |
| 5 | **AI timer** | AI chats run timer but only one real user participates |
| 6 | **No push notifications** | Chat invites only work when app is open |
| 7 | **Ephemeral by design** | Unlocked chats are intentionally destroyed |
| 8 | **Photo via REST** | Image sends use REST (coin deduction); text/gifts use sockets |
| 9 | **Single server instance** | No horizontal scaling; Redis state is per-instance |
| 10 | **Report auto-flag** | 3 reports in 24h flags user; no admin review panel |

### Design Principles

- **Privacy first:** Digits blocked, ephemeral chats, pseudonymous IDs
- **Consent-based persistence:** Safe Zone requires mutual agreement
- **Graceful degradation:** Memory fallback when DB unavailable
- **Real-time first:** Socket.IO for chat; HTTP as fallback for matching
- **Mobile-first:** Web prototype is secondary; mobile is the production client

---

## 20. Fable 5 Prompting Instructions

> **Purpose:** Guide for using **Claude Fable 5** (and Mythos 5) effectively when developing, debugging, or extending TalkieNest.  
> **Source:** [Anthropic Fable 5 Prompting Guide](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5)

Claude Fable 5 plans and executes autonomously better than prior models. **Over-prescriptive step-by-step prompts often degrade output quality.** Use **Goal → Reason → Boundary → Verification** (GRBV) instead of rigid procedural checklists.

### 20.1 Core Prompt Structure (GRBV)

Every agent prompt or skill for TalkieNest should use four blocks:

| Block | What to Include | TalkieNest Example |
|-------|-----------------|-------------------|
| **Goal** | Desired outcome — what "done" looks like | "Fix match queue so P2P users connect within 3 seconds on Wi-Fi" |
| **Reason** | Why this matters — context, user impact | "Users on Explore abandon search after 6s; AI fallback triggers too often" |
| **Boundary** | Hard constraints — what must never happen | "Never commit without user request; never push to main; don't modify `src/` web prototype unless asked" |
| **Verification** | How to self-check before reporting done | "Run server + mobile; confirm `match_found` socket event fires between two test accounts" |

#### Bad vs Good Prompt (TalkieNest)

**Bad (too prescriptive — Opus-era style):**
```
1. Open server/sockets/index.ts
2. Find join_queue handler
3. Add console.log
4. Open matchService.ts
5. Check Redis queue
6. Run npm run dev
7. Test with two phones
...
```

**Good (Fable 5 style):**
```
Goal: P2P matching should deliver match_found to both users within 3s on same LAN.

Reason: Users wait ~6s then hit AI fallback even when another user is in queue.
The bug likely lives in match queue delivery or socket room join timing.

Boundary:
- Only touch server/services/matchService.ts and server/sockets/index.ts
- Do not change AI fallback logic or mobile UI
- Never commit or push

Verification:
- Start server with Redis running
- Two test accounts join queue simultaneously
- Both receive match_found with same roomId within 3s
- Report actual socket event logs as evidence
```

### 20.2 Four-Component Prompt Template

For shorter tasks, use: **Context → Request → Output Format → Constraints**

```text
Context: TalkieNest mobile app uses Expo 57. Chat photos cost 50 coins via
POST /api/coins/send-image. Socket handles text/gifts only.

Request: Add error handling when user has insufficient coins for photo send.
Show a clear Alert in ChatScreen before upload starts.

Output Format: Minimal diff — only ChatScreen.tsx and coinsApi.ts if needed.
Brief summary: what changed, how to test.

Constraints:
- Match existing Alert/style patterns in mobile/src/components/
- Do not add new dependencies
- Do not refactor unrelated chat code
```

### 20.3 API & Harness Settings

| Setting | Recommendation | Notes |
|---------|----------------|-------|
| **Effort** | `high` (default) | Use `xhigh` only for complex multi-file refactors; `low`/`medium` fine for routine fixes |
| **Thinking** | Adaptive (always on) | Do **not** ask model to "show your thinking" in response — triggers `reasoning_extraction` refusal |
| **Thinking display** | `summarized` if UI needs progress | Raw chain-of-thought is never returned |
| **Fallback** | `claude-opus-4-8` | Configure for safety-classifier refusals |
| **Timeouts** | Increase for hard tasks | Fable 5 runs can take many minutes at high effort |

```json
{
  "model": "claude-fable-5-thinking-high",
  "output_config": { "effort": "high" },
  "thinking": { "type": "adaptive", "display": "summarized" },
  "fallbacks": [{ "model": "claude-opus-4-8" }]
}
```

### 20.4 Recommended Instruction Snippets

Copy these into system prompts, skills, or agent rules for TalkieNest work.

#### Brevity & Scope

```text
Lead with the outcome. Do not re-derive facts already in the conversation.
Don't add features, refactor, or introduce abstractions beyond what the task requires.
A bug fix doesn't need surrounding cleanup. Only validate at system boundaries
(user input, external APIs). Match existing code style in the touched files.
```

#### Checkpoints (When to Pause)

```text
Pause for the user only when the work genuinely requires them:
a destructive or irreversible action (git push, db migration on prod),
a real scope change, or input only they can provide.
If you hit one of these, ask and end the turn.
```

#### Long-Run Verification

```text
Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for.
If tests fail, say so with the output. When something is verified, state it plainly.
```

#### Autonomous Pipelines

```text
You are operating autonomously. For reversible actions that follow from the
original request, proceed without asking. End your turn only when the task
is complete or you are blocked on input only the user can provide.
```

#### Boundaries (TalkieNest-Specific)

```text
When the user is describing a problem or asking a question rather than
requesting a change, the deliverable is your assessment. Don't apply a fix
until they ask.

TalkieNest boundaries:
- Production client is mobile/ — not src/ web prototype
- Never commit .env, credentials, or secrets
- Socket events and REST routes must stay in sync (see Section 8–9)
- Digits-in-messages block is server-side security — do not remove
- Safe Zone = mutual agree only — do not auto-lock chats
```

### 20.5 Subagent & Parallel Work Patterns

Fable 5 delegates well. For TalkieNest, use subagents like this:

| Task Type | Subagent Strategy |
|-----------|-------------------|
| Explore codebase | `explore` subagent — "Find all socket events related to match_found" |
| Run tests / build | `shell` subagent — "Run npm run lint and report errors" |
| Security review | `security-review` subagent on branch changes |
| Bug review | `bugbot` subagent on uncommitted changes |

```text
Delegate independent subtasks to subagents and keep working while they run.
For TalkieNest: one subagent can trace server socket flow while another
reads mobile socketService.ts — merge findings at the end.
```

### 20.6 Memory System for TalkieNest

For recurring agent sessions on this repo, maintain a lessons file:

```text
Store one lesson per file with a one-line summary at top.
Record corrections and confirmed approaches, including why they mattered.
Don't save what the repo or chat history already records.
Update existing notes rather than creating duplicates.
```

**Suggested location:** `docs/AGENT_LESSONS.md` (create when needed)

Example entry:
```markdown
## serverHost.json LAN probing
One-line: mobile probes GET /api/match/online-count before picking API host.
Lesson: After network change, call resetApiBaseUrl() or restart app —
cached host may point to unreachable IP.
```

### 20.7 Anti-Patterns to Avoid

| Anti-Pattern | Why It Hurts Fable 5 | TalkieNest Fix |
|--------------|---------------------|----------------|
| 15-step numbered procedures | Model follows wrong steps faithfully | Use GRBV structure |
| "Think step by step" in response | Triggers reasoning extraction refusal | Use adaptive thinking API |
| "Show your work / explain reasoning" | Same refusal risk | Use `thinking.display: summarized` |
| Micro-managing every file edit | Restricts better planning | State goal + boundary only |
| Skipping verification | Fabricated progress on long runs | Require tool-result evidence |
| Reusing Opus 4.8 skills unchanged | Too prescriptive, degrades quality | De-prescribe; keep boundaries only |
| Context budget warnings in UI | Model may suggest new session early | Don't show token countdown to model |

### 20.8 TalkieNest Agent Prompt Examples

#### Example A — Bug Fix

```text
Goal: Chat timer shows 90s but wipes at ~85s on Android.

Reason: Users lose Safe Zone window; reported on physical device over Wi-Fi.
Timer logic spans server/sockets/index.ts (startRoomTimer) and
mobile ChatScreen (timer_tick handler).

Boundary:
- Fix root cause only — no UI redesign
- Timer must respect MATCH_WINDOW_SECONDS env var
- Do not change skip/continue decision logic

Verification:
- Set MATCH_WINDOW_SECONDS=90 in .env
- Match two users, observe timer_tick from 90 down to 0
- Session wipes only at secondsLeft === 0, not before
- Show socket event log timestamps as proof
```

#### Example B — New Feature

```text
Goal: Show peer's isVerified badge in ChatHeader during active chat.

Reason: Verified users should be distinguishable during ephemeral matches
to build trust. Profile data already available in MatchedFriend type.

Boundary:
- Only modify mobile/src/components/chat/ChatHeader.tsx
- Reuse existing verified badge style from ExploreScreen
- No backend changes — isVerified already in match_found payload

Verification:
- Match with a verified test account
- Badge visible in chat header, hidden for unverified peers
- Screenshot or describe UI state
```

#### Example C — Documentation Update

```text
Goal: Update TECHNICAL_DOCUMENTATION.md to reflect new push notification flow.

Reason: Section 19 lists "no push notifications" as limitation — feature
was added in server/notifications/ and mobile/services/pushService.ts.

Boundary:
- Only update docs — no code changes
- Keep existing section numbering and TOC links valid
- Match document's existing tone and table format

Verification:
- Section 6 (Mobile) mentions pushService.ts
- Section 19 limitation #6 removed or updated
- All internal anchor links still resolve
```

### 20.9 Migration Checklist (Opus → Fable 5)

When updating TalkieNest skills, rules, or agent configs:

- [ ] Replace numbered step lists with **Goal / Reason / Boundary / Verification**
- [ ] Remove "show your thinking" / "explain your reasoning" from response instructions
- [ ] Keep hard boundaries: no secrets in commits, no force push, mobile/ is production
- [ ] Add self-verification: "audit claims against tool results"
- [ ] Set effort to `high` by default; test `medium` for simple tasks
- [ ] A/B de-prescribed prompts against old procedural ones on real tasks
- [ ] Add `send_to_user` tool if building long async agent UX (optional)

### 20.10 References

| Resource | URL |
|----------|-----|
| Anthropic — Prompting Claude Fable 5 | https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5 |
| Anthropic — Introducing Claude Fable 5 | https://platform.claude.com/docs/en/about-claude/models/overview |
| Community GRBV guide | https://github.com/byhartvig/fable5-prompting |

---

*This document reflects the codebase as of July 6, 2026. For updates, regenerate from source or maintain this file alongside code changes.*
