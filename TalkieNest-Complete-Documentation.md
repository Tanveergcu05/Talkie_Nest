# TalkieNest — Complete Documentation

**Version:** 1.0.0  
**Last Updated:** July 2026  
**Project:** Talkie_Nest  
**Package:** com.talkienest.app

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Tech Stack](#2-tech-stack)
3. [Project Structure](#3-project-structure)
4. [Setup & Installation](#4-setup--installation)
5. [Environment Variables](#5-environment-variables)
6. [Architecture](#6-architecture)
7. [API Reference](#7-api-reference)
8. [Socket.io Events](#8-socketio-events)
9. [Database Schema](#9-database-schema)
10. [Mobile App](#10-mobile-app)
11. [User Flows & Features](#11-user-flows--features)
12. [Deployment](#12-deployment)
13. [Scripts Reference](#13-scripts-reference)
14. [Troubleshooting](#14-troubleshooting)
15. [Security](#15-security)

---

# 1. Project Overview

**TalkieNest** ek ephemeral social chat app hai jahan users strangers ke saath match hote hain, **90-second timer** ke andar chat karte hain, aur phir **Agree (Safe Zone)** ya **Skip** choose karte hain. Privacy, timed sessions, pseudonymous Talkie IDs, aur virtual coins economy par focus hai.

## Core Concept

- Register with custom **Talkie ID** (e.g. `TN-48291X`) ya auto-generated ID
- **Explore** screen se match queue join karein
- WebSocket se real-time pairing with online users
- **90-second timer** ke andar chat; digits blocked for privacy
- Dono users **Agree** karein to **Safe Zone** (timer pause, chat persist)
- **Skip** se session wipe + cooldown between same pair
- **Coins** — photos (50), gifts (min 50), welcome bonus 1,000
- Optional **identity verification** (phone + ID + selfie)
- **AI fallback** (Google Gemini ya simulated replies) jab real users unavailable hon

## Clients

| Client | Folder | Status |
|--------|--------|--------|
| Mobile App | `mobile/` | Production-ready, fully wired to backend |
| Web Prototype | `src/` | UI prototype only, mock data, no real API |

---

# 2. Tech Stack

| Layer | Technology |
|-------|------------|
| Backend Runtime | Node.js, TypeScript |
| HTTP Server | Express 4 |
| Real-time | Socket.io 4 |
| Database | PostgreSQL 16 |
| Cache / Queues | Redis 7 |
| Auth | JWT + scrypt password hashing |
| AI | Google Gemini (`gemini-2.0-flash`) with simulated fallback |
| Mobile | Expo SDK 57, React Native 0.86, React 19 |
| Mobile Storage | expo-secure-store (JWT), AsyncStorage (chat history) |
| Web Prototype | React 19, Vite 6, Tailwind CSS 4 |
| Dev Tools | concurrently, PowerShell scripts (Android USB) |
| Local Infra | Docker Compose (Postgres + Redis) |

---

# 3. Project Structure

```
Talkie_Nest/
├── server.ts                 # Root entry → server/index.ts
├── package.json              # Root scripts & dependencies
├── index.html                # Vite SPA shell
├── vite.config.ts
├── tsconfig.json
├── .env.example
├── docker-compose.yml        # Postgres + Redis
│
├── server/                   # Backend
│   ├── index.ts              # Express + Socket.io bootstrap
│   ├── config/env.ts         # Environment config
│   ├── db/
│   │   ├── pool.ts           # PostgreSQL pool
│   │   ├── migrate.ts        # SQL migration runner
│   │   └── migrations/       # 001–003 SQL files
│   ├── redis/client.ts       # Redis client + key helpers
│   ├── routes/               # auth, match, coins, chat
│   ├── services/             # auth, match, chat, coins, verification, aiFallback
│   ├── sockets/              # Socket.io handlers
│   ├── middleware/           # JWT auth, rate limiting
│   ├── store/memory.ts       # In-memory fallback store
│   └── utils/                # ids, password, passwordPolicy
│
├── src/                      # Web UI prototype (mock data)
│   ├── main.tsx, App.tsx
│   └── components/           # Welcome, Login, Signup, Explore, Chat
│
├── mobile/                   # Production mobile app
│   ├── App.tsx → src/App.tsx
│   ├── app.json              # Expo config (com.talkienest.app)
│   ├── android/              # Native Android build
│   ├── assets/               # Icons, logos, splash
│   └── src/
│       ├── App.tsx           # Navigation + socket lifecycle
│       ├── config.ts         # API URL resolution
│       ├── serverHost.json   # Baked LAN IP for dev
│       ├── components/       # Screens + chat subcomponents
│       ├── services/         # API, socket, auth, match, coins
│       └── utils/            # Helpers and constants
│
└── scripts/                  # PowerShell dev tooling
    ├── run-phone.ps1         # Native Android build + deploy
    ├── start-expo-usb.ps1    # Expo over USB
    └── setup-adb.ps1         # adb configuration
```

---

# 4. Setup & Installation

## Prerequisites

| Tool | Version | Required For |
|------|---------|--------------|
| Node.js | 18+ | Backend + mobile |
| npm | Latest | Package management |
| Docker Desktop | Latest | PostgreSQL + Redis (optional) |
| Android Studio | Latest | Native Android builds |
| Android SDK + NDK 27.1.12297006 | — | `npm run phone` |
| USB debugging phone | — | Physical device testing |

> Docker ke bina bhi app chal sakti hai — backend automatically **in-memory store** use karta hai.

## Quick Start

```bash
# 1. Install dependencies
cd C:\dev\Talkie_Nest
npm install

# 2. Configure environment
cp .env.example .env

# 3. Start database (optional)
npm run docker:up
npm run db:migrate

# 4. Start server
npm run dev

# 5. Mobile app (separate terminal)
cd mobile && npm install && npm start

# Or both together
npm run app
```

Server: `http://localhost:3000`

## Backend Setup

```bash
npm install
cp .env.example .env
npm run docker:up      # Postgres + Redis
npm run db:migrate     # Apply migrations
npm run dev            # Start server
```

Docker containers:
- **PostgreSQL 16** — port `5432`, user/pass/db: `talkienest`
- **Redis 7** — port `6379`

## Mobile Setup

```bash
cd mobile
npm install
npm start
```

### API URL Configuration

Mobile app automatically server detect karti hai:

1. `mobile/src/serverHost.json` — baked LAN IP (Wi-Fi)
2. Expo manifest host (dev client)
3. `localhost` / `127.0.0.1` (USB + adb reverse)

`mobile/src/serverHost.json`:
```json
{
  "host": "192.168.x.x",
  "port": 3000
}
```

### Android USB Development

```bash
npm run phone:setup    # adb setup
npm run phone:app      # server + USB Expo
npm run phone          # full native Android build + deploy
```

## Combined Development Commands

| Command | Description |
|---------|-------------|
| `npm run app` | Server + mobile Expo (Wi-Fi/LAN) |
| `npm run phone:app` | Server + USB Expo |
| `npm run phone` | Native Android APK build + install |

## Production Build

```bash
npm run build    # Vite client + esbuild server
npm start        # node dist/server.cjs
```

---

# 5. Environment Variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `GEMINI_API_KEY` | (empty) | Google Gemini API; simulated replies if missing |
| `APP_URL` | `http://localhost:3000` | App URL |
| `PORT` | `3000` | Server port |
| `NODE_ENV` | `development` | `production` serves static `dist/` |
| `DATABASE_URL` | `postgresql://talkienest:talkienest@localhost:5432/talkienest` | PostgreSQL |
| `REDIS_URL` | `redis://localhost:6379` | Redis |
| `JWT_SECRET` | (change in prod) | JWT signing secret |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `AI_FALLBACK_ENABLED` | `true` | Enable AI matching fallback |
| `MATCH_WINDOW_SECONDS` | `90` | Chat timer duration |
| `MATCH_QUEUE_TIMEOUT_SECONDS` | `5` | Queue timeout |
| `RECONNECT_GRACE_SECONDS` | `5` | Reconnect grace period |

---

# 6. Architecture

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
│  Express (REST) + Socket.io (Real-time) + Vite (dev only)   │
│         │                                                    │
│  Services: auth │ match │ chat │ coins │ verification │ AI  │
│         │                                                    │
│  PostgreSQL 16 (persistent)  +  Redis 7 (queues/presence) │
│  In-Memory Store (fallback when DB/Redis unavailable)        │
└──────────────────────────────────────────────────────────────┘
```

## Entry Points

| File | Role |
|------|------|
| `server.ts` | Root entry → `server/index.ts` |
| `server/index.ts` | Express + Socket.io + Vite bootstrap |
| `mobile/index.ts` | Expo entry → `src/App.tsx` |
| `src/main.tsx` | Web prototype entry |

## Backend Services

| Service | Responsibility |
|---------|----------------|
| `authService.ts` | Registration, login, scrypt password hashing |
| `matchService.ts` | Queue, pairing, presence, cooldowns, reconnect |
| `chatService.ts` | Messages, agree/skip decisions, wipe, reports |
| `coinService.ts` | Wallet, transactions, gifts, deductions |
| `verificationService.ts` | Identity verification, public profiles |
| `aiFallbackService.ts` | Gemini + simulated bilingual replies |

## Storage Strategy

```
PostgreSQL OK + Redis OK  →  Full production mode
Either fails              →  In-memory store (dev fallback)
```

## Match Queue Flow

```
User A joins queue ──┐
                     ├──► Redis queue ──► Pair found ──► match_found event
User B joins queue ──┘         │
                               └──► Timeout (~5s) ──► AI fallback
```

## Chat Room Lifecycle

```
match_found → join_room → timer_tick (90s)
    ├── Both agree → session_locked (Safe Zone)
    ├── Skip → session_wiped + cooldown
    └── Timeout → session_wiped
```

## Authentication Flow

```
Register/Login (REST)
  → Password: 8–12 chars, letters + digits
  → Talkie ID: 3–32 chars, alphanumeric + - _
  → scrypt hash with random salt
  → JWT: { id, userId, displayName }
  → Mobile: expo-secure-store

HTTP: Authorization: Bearer <token>
Socket: auth.token in handshake
```

---

# 7. API Reference

**Base URL:** `http://localhost:3000`  
**Auth:** `Authorization: Bearer <jwt_token>`

## Auth — `/api/auth`

### POST `/register`
Register new user. Rate limit: 60 req/min per IP.

**Request:**
```json
{
  "userId": "TN-48291X",
  "displayName": "Ali",
  "password": "pass1234",
  "gender": "male",
  "age": 22,
  "interests": ["music", "gaming"]
}
```

**Response:**
```json
{
  "token": "eyJhbG...",
  "user": {
    "id": "uuid",
    "userId": "TN-48291X",
    "displayName": "Ali",
    "coinsBalance": 1000,
    "isVerified": false
  }
}
```

### POST `/login`
Login with display name + password. Returns token + user.

### GET `/me`
Current user profile. Auth required.

### POST `/verify`
Submit identity verification (phone, ID card, selfie base64). Auth required.

### GET `/profile/:userId`
Public profile of another user. Auth required.

---

## Match — `/api/match`

### GET `/online-count`
Online + free user counts. No auth required.

**Response:** `{ "online": 12, "free": 8 }`

### POST `/join`
Join match queue (HTTP fallback). Auth required.

### POST `/cancel`
Leave match queue. Auth required.

### POST `/ai-fallback`
Get AI chat partner. Auth required.

### GET `/user-status/:userId`
Check if user is online. Auth required.

### POST `/reconnect/:peerId`
Resume locked chat with peer. Auth required.

---

## Coins — `/api/coins`

### GET `/balance`
Current wallet balance. Auth required.

### GET `/history`
Transaction history. Auth required.

### POST `/unlock-welcome`
Unlock welcome bonus (in-memory only). Auth required.

### POST `/claim-welcome`
Claim 1,000 welcome coins. Auth required.

### POST `/load`
Simulated coin purchase. Auth required. Body: `{ "amount": 500 }`

### POST `/send-image`
Send image message (50 coins). Auth required.

---

## Chat — `/api/chat`

### POST `/report`
Report a user. 3 unique reporters in 24h → user flagged. Auth required.

### POST `/respond`
Legacy Gemini AI reply endpoint. No auth.

---

## Error Responses

```json
{ "error": "Error message here" }
```

| Code | Meaning |
|------|---------|
| 400 | Validation error |
| 401 | Missing/invalid token |
| 404 | Not found |
| 429 | Rate limit exceeded |
| 500 | Server error |

---

# 8. Socket.io Events

**Connection:** `io(url, { auth: { token: jwt } })`

## Client → Server

| Event | Payload | Description |
|-------|---------|-------------|
| `join_queue` | — | Match queue join |
| `leave_queue` | — | Queue leave |
| `set_busy` | — | User busy (in chat) |
| `set_free` | — | User free (on explore) |
| `join_room` | `{ roomId }` | Join chat room |
| `send_message` | `{ roomId, text, type? }` | Send text message |
| `typing` | `{ roomId, active }` | Typing indicator |
| `decision` | `{ roomId, decision }` | `agree` or `skip` |
| `send_gift` | `{ roomId, amount }` | Send coins gift (min 50) |
| `delete_message` | `{ messageId, scope }` | `me` or `everyone` |
| `view_once_opened` | `{ messageId }` | View-once opened |

## Server → Client

| Event | Payload | Description |
|-------|---------|-------------|
| `presence_update` | `{ online, free }` | Online counts |
| `chat_invite` | `{ from, displayName }` | Friend invite |
| `match_found` | `{ roomId, chatId, peer }` | Match successful |
| `queue_waiting` | `{ message }` | Waiting in queue |
| `chat_history` | `{ messages }` | Room history on join |
| `timer_tick` | `{ secondsLeft }` | Countdown update |
| `session_wiped` | `{ reason }` | Session ended |
| `session_locked` | `{ ... }` | Safe Zone activated |
| `new_message` | `{ id, text, sender }` | Incoming message |
| `message_ack` | `{ id }` | Own message confirmed |
| `peer_status` | `{ userId, online }` | Peer online/offline |
| `peer_continue_request` | `{ ... }` | Peer agreed |
| `continue_waiting` | `{ ... }` | Waiting for peer |
| `typing` | `{ active }` | Peer typing |
| `gift_sent` | `{ balance, amount }` | Gift confirmation |
| `coins_updated` | `{ balance }` | Balance update |
| `message_deleted` | `{ messageId, scope }` | Message deleted |
| `view_once_opened` | `{ messageId }` | View-once opened |
| `room_unavailable` | `{ roomId }` | Room expired |
| `error_message` | `{ error }` | Error (e.g. digits blocked) |

---

# 9. Database Schema

## PostgreSQL Tables

### `users`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| user_id | VARCHAR(32) | — | Unique Talkie ID |
| display_name | VARCHAR(100) | — | Login name |
| gender | VARCHAR(32) | — | Optional |
| age | INTEGER | — | Optional |
| interests | JSONB | [] | Interest array |
| password_hash | VARCHAR(255) | — | scrypt salt:hash |
| coins_balance | INTEGER | 1000 | Wallet |
| has_purchased_coins | BOOLEAN | false | |
| is_flagged | BOOLEAN | false | 3+ reports |
| is_verified | BOOLEAN | false | |
| verification_phone | VARCHAR(32) | — | |
| verification_selfie | TEXT | — | Base64 |
| avatar_uri | TEXT | — | From selfie |
| created_at | TIMESTAMPTZ | NOW() | |

### `chats`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | — | PK |
| room_id | VARCHAR(64) | — | Unique room ID |
| user_a_id | UUID | — | FK users |
| user_b_id | UUID | — | FK users (null for AI) |
| is_locked | BOOLEAN | false | Safe Zone |
| mode | VARCHAR(16) | p2p | p2p or ai_test |
| expires_at | TIMESTAMPTZ | — | Null when locked |
| user_a_agreed | BOOLEAN | false | |
| user_b_agreed | BOOLEAN | false | |

### `messages`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID | PK |
| chat_id | UUID | FK chats |
| sender_id | UUID | FK users (null for AI) |
| content_type | VARCHAR(16) | text or image |
| body | TEXT | Content |
| is_view_once | BOOLEAN | |
| is_deleted | BOOLEAN | |
| deleted_for | VARCHAR(16) | me, everyone, viewed |

### `reports`, `match_cooldowns`, `coin_transactions`

- **reports:** reporter_id, reported_user_id, chat_id, reason
- **match_cooldowns:** user_a_id + user_b_id (PK), rounds_left (default 3)
- **coin_transactions:** user_id, amount, type (welcome/purchase/spend/bonus)

## Migrations

| File | Changes |
|------|---------|
| 001_initial.sql | users, chats, messages, reports, match_cooldowns |
| 002_coins_welcome.sql | coin_transactions, has_purchased_coins |
| 003_password.sql | Password schema updates |
| 003_verification.sql | Verification columns |

```bash
npm run db:migrate
```

## Redis Keys

| Key | Purpose |
|-----|---------|
| match:queue:all | Match queue |
| online:users | Online user set |
| socket:{userId} | Socket ID mapping |
| user:busy:{userId} | Busy flag |
| room:{roomId} | Room metadata |
| cooldown:{userA}:{userB} | Skip cooldown |
| match:result:{userId} | Pending match delivery |

---

# 10. Mobile App

## App Info

| Property | Value |
|----------|-------|
| Framework | Expo SDK 57 |
| React Native | 0.86.0 |
| Package | com.talkienest.app |
| Version | 1.0.0 |

## Screens

| Screen | File | Description |
|--------|------|-------------|
| Welcome | AuthScreens.tsx | Landing page |
| Login / Sign Up | AuthScreens.tsx | Authentication |
| Explore | ExploreScreen.tsx | Main hub (3 tabs) |
| Searching | SearchingScreen.tsx | Match queue |
| Chat | ChatScreen.tsx | Full chat (lazy loaded) |
| Coins | CoinsScreen.tsx | Wallet UI |

### Explore Tabs
1. **Explore** — Connect, online count, streak
2. **Profile** — Edit, verification, settings
3. **Chats** — Saved sessions

## Services

| Service | File | Purpose |
|---------|------|---------|
| API Client | apiClient.ts | Fetch + host probing |
| Socket | socketService.ts | Socket.io lifecycle |
| Auth | authApi.ts | Register, login |
| Match | matchApi.ts | Queue, reconnect |
| Coins | coinsApi.ts | Balance, purchases |
| Chat History | chatHistoryService.ts | Local sessions |
| Streak | streakService.ts | Daily streak (client-only) |

## Local Storage

| Data | Storage | Library |
|------|---------|---------|
| JWT | Secure | expo-secure-store |
| Chat history | Persistent | AsyncStorage |
| Profile extras | Persistent | AsyncStorage |
| Daily streak | Persistent | AsyncStorage |

## Key Dependencies

expo ~57, expo-secure-store, expo-image-picker, socket.io-client, lucide-react-native, react-native-reanimated, react-native-svg, react-native-keyboard-controller

---

# 11. User Flows & Features

## Registration

```
Welcome → Sign Up (name, age, gender, interests, password, Talkie ID)
       → Server validates → JWT → Explore Screen
```

- Talkie ID: 3–32 chars, alphanumeric + - _
- Password: 8–12 chars, letters + digits
- Welcome bonus: 1,000 coins

## Matching

```
Connect → Searching → join_queue → match_found → Chat Screen
```

- Queue timeout (~5s) → AI fallback
- Server unavailable → local mock match

## Chat Session

```
join_room → 90s timer → Agree or Skip
```

| Action | Result |
|--------|--------|
| Both Agree | Safe Zone — timer pause, chat persists |
| Skip | Session wiped, cooldown applied |
| Timeout | Session wiped |

## Messaging

| Feature | Details |
|---------|---------|
| Text | Real-time via Socket.io |
| Digit blocking | Numbers rejected server-side |
| Images | 50 coins per send |
| View-once | Deleted after viewing |
| Gifts | Min 50 coins, P2P only |
| Chat themes | Multiple backgrounds |

## Coins Economy

| Action | Cost/Amount |
|--------|-------------|
| Welcome bonus | 1,000 coins |
| Send image | 50 coins |
| Send gift | Min 50 coins |
| Purchase | Simulated load |

## Verification

Phone + ID card photo + selfie → `is_verified = true` → verified badge

## Reporting

3 unique reporters in 24h → user flagged (`is_flagged = true`)

## Privacy Features

- Pseudonymous Talkie IDs
- Digit blocking in messages
- Ephemeral sessions (skip/timeout wipes)
- View-once media
- 90-second decision window
- Report/flagging system

---

# 12. Deployment

## Production Build

```bash
npm run build
npm start    # node dist/server.cjs
```

Production `.env`:
```env
NODE_ENV=production
JWT_SECRET=<64+ char random string>
DATABASE_URL=postgresql://...
REDIS_URL=redis://...
APP_URL=https://your-domain.com
```

## Infrastructure

| Service | Minimum |
|---------|---------|
| Node.js | 1 vCPU, 512MB RAM |
| PostgreSQL 16 | Managed recommended |
| Redis 7 | Managed recommended |

## Nginx Reverse Proxy

```nginx
location / {
    proxy_pass http://localhost:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```

## Mobile Deployment

```bash
cd mobile
npx expo run:android
npx eas build --platform android   # EAS (not yet configured)
```

## Security Checklist

- [ ] Strong JWT_SECRET (64+ chars)
- [ ] HTTPS everywhere
- [ ] PostgreSQL strong password
- [ ] Redis authentication
- [ ] CORS restricted (currently *)
- [ ] usesCleartextTraffic: false on mobile
- [ ] Database backups

---

# 13. Scripts Reference

| Command | Description |
|---------|-------------|
| `npm run dev` | Backend + Vite web prototype |
| `npm run server` | Backend only |
| `npm run mobile` | Expo start |
| `npm run mobile:usb` | Expo USB mode |
| `npm run app` | Server + mobile together |
| `npm run phone` | Native Android build via USB |
| `npm run phone:app` | Server + USB Expo |
| `npm run phone:setup` | adb setup |
| `npm run build` | Production build |
| `npm run start` | Production server |
| `npm run db:migrate` | Run SQL migrations |
| `npm run docker:up` | Start Postgres + Redis |
| `npm run lint` | TypeScript check |

---

# 14. Troubleshooting

### Mobile server se connect nahi ho rahi
1. PC aur phone same Wi-Fi par hon
2. `serverHost.json` mein sahi LAN IP set karein
3. Windows Firewall port 3000 allow karein
4. USB: `npm run phone:setup`

### Database connection fail
```bash
docker compose ps
npm run docker:up
npm run db:migrate
```
Docker nahi hai to in-memory mode chalega.

### Android build fail
- SDK Platform 35+ install karein
- NDK 27.1.12297006 install karein
- `npm run phone:finish` run karein

### Gemini AI replies nahi
`.env` mein `GEMINI_API_KEY` set karein.

---

# 15. Security

| Feature | Implementation |
|---------|----------------|
| Password hashing | scrypt with per-user salt |
| JWT auth | Bearer token, configurable expiry |
| Rate limiting | 60 req/min on auth routes |
| Digit blocking | Server rejects number messages |
| Ephemeral sessions | Skip/timeout wipes chat |
| View-once media | Server tracks open state |
| Report flagging | 3 reporters in 24h → flagged |
| Token storage | expo-secure-store on mobile |

---

**End of TalkieNest Complete Documentation**

*Generated for Talkie_Nest project — July 2026*
