# Setup Guide

TalkieNest ko locally run karne ke liye yeh guide follow karein.

## Prerequisites

| Tool | Version | Required For |
|------|---------|--------------|
| Node.js | 18+ recommended | Backend + mobile |
| npm | Latest | Package management |
| Docker Desktop | Latest | PostgreSQL + Redis (optional) |
| Android Studio | Latest | Native Android builds |
| Android SDK + NDK 27.1.12297006 | — | `npm run phone` |
| USB debugging enabled phone | — | Physical device testing |

> **Note:** Docker ke bina bhi app chal sakti hai — backend automatically **in-memory store** use karta hai agar PostgreSQL ya Redis unavailable ho.

---

## 1. Backend Setup

```bash
cd C:\dev\Talkie_Nest
npm install
```

### Environment Variables

```bash
cp .env.example .env
```

`.env` file edit karein:

```env
# Gemini AI (optional — simulated replies agar empty ho)
GEMINI_API_KEY=your_key_here

# Server
APP_URL=http://localhost:3000
PORT=3000
NODE_ENV=development

# Database (Docker default)
DATABASE_URL=postgresql://talkienest:talkienest@localhost:5432/talkienest

# Redis (Docker default)
REDIS_URL=redis://localhost:6379

# Auth — production mein strong secret use karein
JWT_SECRET=change-me-in-production-use-long-random-string
JWT_EXPIRES_IN=7d

# Matching
AI_FALLBACK_ENABLED=false
MATCH_WINDOW_SECONDS=90
MATCH_QUEUE_TIMEOUT_SECONDS=5
RECONNECT_GRACE_SECONDS=5
```

### Database (Optional but Recommended)

```bash
npm run docker:up      # Postgres + Redis start
npm run db:migrate     # SQL migrations apply
```

Docker containers:
- **PostgreSQL 16** — port `5432`, user/pass/db: `talkienest`
- **Redis 7** — port `6379`

### Start Server

```bash
npm run dev
```

Server `http://localhost:3000` par chalega. Development mode mein Vite HMR bhi same port par available hai.

---

## 2. Mobile App Setup

```bash
cd mobile
npm install
npm start
```

Expo Dev Tools browser mein khulenge. Android emulator ya physical device se connect karein.

### API URL Configuration

Mobile app automatically server detect karti hai. Host priority:

1. `mobile/src/serverHost.json` — baked LAN IP (Wi-Fi par bina cable ke)
2. Expo manifest host (dev client)
3. `localhost` / `127.0.0.1` (USB + `adb reverse`)

**LAN IP set karna:**

`mobile/src/serverHost.json` edit karein:

```json
{
  "host": "192.168.x.x",
  "port": 3000
}
```

Apna PC ka local IP `ipconfig` (Windows) se check karein.

### Android USB Development

```bash
# Root se
npm run phone:setup    # adb setup
npm run phone:app      # server + USB Expo
npm run phone          # full native Android build + deploy
```

USB mode mein `adb reverse tcp:3000 tcp:3000` automatically setup hota hai taake phone `localhost:3000` se server reach kar sake.

---

## 3. Combined Development

| Command | Kya chalta hai |
|---------|----------------|
| `npm run app` | Server + mobile Expo (Wi-Fi/LAN) |
| `npm run phone:app` | Server + USB Expo |
| `npm run phone` | Native Android APK build + install |

---

## 4. Web Prototype

Root `src/` folder mein Vite + React web UI hai. Yeh **mock data** use karti hai — real backend se connected nahi.

```bash
npm run dev   # Server ke saath web prototype bhi serve hoti hai
```

Browser mein `http://localhost:3000` kholen.

---

## 5. Production Build

```bash
npm run build    # Vite client → dist/ + esbuild server → dist/server.cjs
npm start        # Production server
```

Production mein:
- `NODE_ENV=production` set karein
- Strong `JWT_SECRET` use karein
- PostgreSQL + Redis required (in-memory fallback production ke liye suitable nahi)

---

## Troubleshooting

### Mobile server se connect nahi ho rahi

1. PC aur phone same Wi-Fi par hon
2. `serverHost.json` mein sahi LAN IP set karein
3. Windows Firewall port 3000 allow karein
4. USB ke liye: `npm run phone:setup` run karein

### Database connection fail

```bash
docker compose ps          # containers running check karein
npm run docker:up          # restart
npm run db:migrate         # migrations re-run
```

Agar Docker nahi hai, app in-memory mode mein chalegi (data restart par wipe ho jayega).

### Android native build fail

- Android Studio mein SDK Platform 36 install karein
- NDK 27.1.12297006 install karein: `npm run ndk` progress check karein
- `npm run phone:finish` SDK setup complete karein

### Gemini AI replies nahi aa rahi

`.env` mein `GEMINI_API_KEY` set karein. Bina key ke simulated bilingual replies use hote hain.
