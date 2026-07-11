# TalkieNest — Step-by-Step Implementation Road Map

**Report date:** July 10, 2026  
**Project:** TalkieNest (Ephemeral Social Chat App)  
**Current status:** MVP 83% · Production Launch 58%

---

## Overall Flow

| Step | Phase | Description |
|:----:|-------|-------------|
| 1 | Profile Sync | Server par profile update API + mobile connect |
| 2 | Server Deploy + HTTPS | Cloud par backend live karna |
| 3 | Mobile Production Build | EAS build + Play Store AAB |
| 4 | Real Payments | Google Play Billing integrate karna |
| 5 | Push Notifications | Firebase FCM + expo-notifications |
| 6 | Testing & QA | Automated tests + CI pipeline |
| 7 | Admin Dashboard + Polish | Admin UI, video fix, CI/CD |
| 8 | Play Store Launch | Public release |

---

## PHASE 1 — Profile Sync API (Pehla Kaam)

**Priority:** P0 | **Time:** 1–2 days | **Impact:** +5%

### Problem

Profile edit abhi sirf phone par save hoti hai (AsyncStorage). Server par sync nahi hoti — doosre users ko purana naam/interests dikhte hain.

### Kahan kaam hoga

| Layer | Files |
|-------|-------|
| Database | `server/db/migrations/` — naya migration (agar avatar column chahiye) |
| Backend Service | `server/services/authService.ts` |
| Backend Route | `server/routes/auth.ts` |
| API Docs | `docs/API.md` |
| Mobile API | `mobile/src/services/authApi.ts` |
| Mobile UI | `mobile/src/components/ExploreScreen.tsx` |
| Local Storage | `mobile/src/services/profileStorage.ts` |

### Step-by-step

**Step 1.1 — Database check**

- `server/db/migrations/001_initial.sql` dekho — `users` table mein `display_name`, `interests`, `gender`, `age` columns hain ya nahi
- Agar avatar server par chahiye to naya file: `server/db/migrations/005_profile_avatar.sql`

**Step 1.2 — Backend service**

- `server/services/authService.ts` mein naya function: `updateUserProfile(userId, { displayName, interests, age, gender })`
- Validation: interests max 5, displayName required

**Step 1.3 — API route**

- `server/routes/auth.ts` mein add karo: `PATCH /api/auth/me` ya `PUT /api/auth/profile`
- JWT auth required (`authMiddleware` already hai)

**Step 1.4 — Mobile service**

- `mobile/src/services/authApi.ts` mein `updateProfile(data)` function jo `apiFetch('/api/auth/me', { method: 'PATCH', body })` call kare

**Step 1.5 — Mobile UI connect**

- `mobile/src/components/ExploreScreen.tsx` mein profile save handler ab sirf `saveLocalProfile()` nahi — pehle server API call, phir local cache update

**Step 1.6 — Test**

```bash
npm run dev          # server
cd mobile && npm start
```

Profile tab → naam/interests change → app restart → changes server se load hon.

---

## PHASE 2 — Production Server Deploy (Doosra Kaam)

**Priority:** P0 | **Time:** 2–3 days | **Impact:** +12%

### Problem

App abhi sirf local (`localhost:3000`) par chalti hai. Production ke liye server cloud par HTTPS ke saath chahiye.

### Kahan kaam hoga

| Layer | Files / Location |
|-------|------------------|
| Docker | Naya: `Dockerfile` (root) |
| Compose | `docker-compose.yml` (already Postgres + Redis) |
| Env | `.env` (production values) |
| Server config | `server/config/env.ts` |
| Server entry | `server/index.ts`, `server.ts` |
| Build | `package.json` → `npm run build` |
| Docs | `docs/DEPLOYMENT.md` |

### Step-by-step

**Step 2.1 — Production `.env` setup**

```env
NODE_ENV=production
PORT=3000
APP_URL=https://api.talkienest.com
DATABASE_URL=postgresql://...
REDIS_URL=redis://...
JWT_SECRET=<64+ char random string>
GEMINI_API_KEY=...
ADMIN_KEY=<strong key>
```

**Step 2.2 — Dockerfile banao (root folder)**

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY dist/ ./dist/
EXPOSE 3000
CMD ["node", "dist/server.cjs"]
```

**Step 2.3 — Build locally**

```bash
npm run build        # dist/ folder banega
npm run db:migrate   # PostgreSQL par tables
```

**Step 2.4 — Cloud server choose karo**

- Railway / Render / Fly.io — easy start
- VPS (DigitalOcean, Hetzner) — zyada control
- AWS / GCP — scale ke liye

**Step 2.5 — Database + Redis deploy**

```bash
docker compose up -d postgres redis
```

Ya managed service: Supabase (Postgres), Upstash (Redis)

**Step 2.6 — HTTPS setup (Nginx reverse proxy)**

- Domain point karo server IP par
- Let's Encrypt SSL certificate
- Nginx WebSocket support (Socket.io ke liye zaroori)

**Step 2.7 — Server start**

```bash
npm start   # node dist/server.cjs
```

**Step 2.8 — Verify**

- `https://your-domain.com/api/match/online-count` → JSON response
- Socket.io connect test karo mobile se

---

## PHASE 3 — Mobile Production Build (EAS + Play Store)

**Priority:** P0 | **Time:** 2–3 days | **Impact:** +10%

### Problem

App dev mode mein chalti hai (`serverHost.json` LAN IP). Play Store ke liye signed AAB chahiye.

### Kahan kaam hoga

| Layer | Files |
|-------|-------|
| Expo config | `mobile/app.json` |
| API URL | `mobile/src/config.ts`, `mobile/src/serverHost.json` |
| EAS config | Naya: `mobile/eas.json` |
| Android native | `mobile/android/` |
| Assets | `mobile/assets/` (icon, splash) |

### Step-by-step

**Step 3.1 — Production API URL**

`mobile/src/serverHost.json` update:

```json
{
  "host": "api.talkienest.com",
  "port": 443,
  "useHttps": true
}
```

**Step 3.2 — Security fix**

`mobile/app.json` mein: `"usesCleartextTraffic": false` (tab jab HTTPS live ho)

**Step 3.3 — EAS setup**

```bash
cd mobile
npm install -g eas-cli
eas login
eas init
```

**Step 3.4 — Android signing key**

```bash
eas credentials
```

**Step 3.5 — Production build**

```bash
eas build --platform android --profile production
```

**Step 3.6 — Play Store listing**

Google Play Console par: app name, description, screenshots, privacy policy URL, content rating, `.aab` upload

**Step 3.7 — Internal testing**

Play Console → Internal testing track → testers add karo

---

## PHASE 4 — Real Payments (Google Play Billing)

**Priority:** P1 | **Time:** 3–5 days | **Impact:** +8%

### Problem

Coins abhi simulated hain — `POST /api/coins/load` bina real payment ke coins add karta hai.

### Kahan kaam hoga

| Layer | Files |
|-------|-------|
| Backend route | `server/routes/coins.ts` |
| Backend service | `server/services/coinService.ts` |
| Database | `server/db/migrations/` — purchase receipts table |
| Mobile UI | `mobile/src/components/CoinsScreen.tsx` |
| Mobile service | `mobile/src/services/coinsApi.ts` |
| New package | `react-native-iap` ya `expo-in-app-purchases` |

### Step-by-step

**Step 4.1** — Google Play Console mein in-app products banao (`coins_500`, `coins_1000`, etc.)

**Step 4.2** — Mobile: `npx expo install react-native-iap`

**Step 4.3** — `CoinsScreen.tsx` mein purchase flow → Google Play dialog → receipt server ko bhejo

**Step 4.4** — Backend: `POST /api/coins/verify-purchase` — Google receipt verify → coins add

**Step 4.5** — Production mein simulated `POST /api/coins/load` disable karo

---

## PHASE 5 — Push Notifications

**Priority:** P1 | **Time:** 2–3 days | **Impact:** +7%

### Problem

Explore screen par notification toggle hai lekin real push nahi — `expo-notifications` use nahi ho raha.

### Kahan kaam hoga

| Layer | Files |
|-------|-------|
| Mobile package | `expo-notifications`, `expo-device` |
| Mobile app entry | `mobile/src/App.tsx` |
| Explore UI | `mobile/src/components/ExploreScreen.tsx` |
| New service | `mobile/src/services/notificationService.ts` |
| Backend | `server/sockets/index.ts`, naya push service |
| Database | `users` table — `push_token` column |

### Step-by-step

**Step 5.1** — `npx expo install expo-notifications expo-device`

**Step 5.2** — Firebase project + `google-services.json` → `mobile/android/app/`

**Step 5.3** — App start par push token lo → `POST /api/auth/push-token`

**Step 5.4** — Backend push send karo on: `chat_invite`, `match_found`, gift received

**Step 5.5** — Explore notification toggle real permission se connect karo

---

## PHASE 6 — Testing & QA

**Priority:** P1 | **Time:** 3–4 days | **Impact:** +10%

### Problem

Project mein koi automated test nahi hai.

### Kahan kaam hoga

| Layer | Files (naya) |
|-------|--------------|
| Test runner | `vitest` + `supertest` |
| Backend tests | `server/__tests__/auth.test.ts`, `match.test.ts`, `chat.test.ts` |
| Mobile tests | `mobile/__tests__/` |
| CI | `.github/workflows/test.yml` |

### Critical flows to test

1. Register → JWT milta hai
2. Login → token valid
3. Join queue → match_found
4. Send message → saved
5. Agree both → session_locked
6. Skip → session_wiped
7. Coins deduct on image send

---

## PHASE 7 — Admin Dashboard (P2)

**Priority:** P2 | **Time:** 3–5 days | **Impact:** +5%

Admin API ready hai (`server/routes/admin.ts`) lekin UI nahi.

- Simple React admin page: stats, users, reports, ban/unban
- Auth: `X-Admin-Key` header
- Internal use only

---

## PHASE 8 — Video Playback Fix (P2)

**Priority:** P2 | **Time:** 1–2 days | **Impact:** +3%

`mobile/src/components/chat/AvVideo.tsx` placeholder hai. Fix: `expo-video` try karo ya thumbnail + external player.

---

## PHASE 9 — CI/CD Pipeline (P2)

**Priority:** P2 | **Time:** 1–2 days | **Impact:** +5%

- `.github/workflows/deploy.yml`
- `git push main` → tests → build → deploy
- `git tag v1.0.1` → EAS build → Play Store submit

---

## Recommended Timeline

| Week | Kaam | Completion Target |
|------|------|-------------------|
| Week 1 | Phase 1 (Profile) + Phase 2 start (Deploy) | 88% |
| Week 2 | Phase 2 finish (HTTPS live) + Phase 3 (EAS build) | 95% launch infra |
| Week 3 | Phase 4 (Payments) + Phase 5 (Push) | Monetization ready |
| Week 4 | Phase 6 (Tests) + Play Store submit | Launch |
| Week 5+ | Phase 7–9 (Admin, Video, CI/CD) | Polish |

---

## Quick Reference — Kaunsa Kaam Kahan Se Shuru Karein

### 1. Profile Sync

| # | File / Location | Action |
|---|-----------------|--------|
| 1 | `server/routes/auth.ts` | `PATCH /api/auth/me` route add karo |
| 2 | `server/services/authService.ts` | `updateUserProfile()` function likho |
| 3 | `mobile/src/services/authApi.ts` | `updateProfile()` API call add karo |
| 4 | `mobile/src/components/ExploreScreen.tsx` | Save button ko server se connect karo |

### 2. Server Deploy

| # | File / Location | Action |
|---|-----------------|--------|
| 1 | `Dockerfile` (new, root folder) | Node app container image banao |
| 2 | `.env` (production) | JWT, DB, Redis, API keys set karo |
| 3 | `docker-compose.yml` | Postgres + Redis containers start karo |
| 4 | Cloud VPS + Nginx + SSL | Domain, HTTPS, WebSocket proxy setup karo |

### 3. Mobile Production

| # | File / Location | Action |
|---|-----------------|--------|
| 1 | `mobile/eas.json` (new) | EAS build profiles configure karo |
| 2 | `mobile/app.json` | `usesCleartextTraffic: false`, version bump |
| 3 | `mobile/src/serverHost.json` | Production API URL set karo |
| 4 | Google Play Console | AAB upload, listing, internal testing |

### 4. Real Payments

| # | File / Location | Action |
|---|-----------------|--------|
| 1 | `mobile/src/components/CoinsScreen.tsx` | Google Play purchase UI + flow |
| 2 | `server/routes/coins.ts` | `POST /api/coins/verify-purchase` endpoint |
| 3 | Google Play In-App Products | `coins_500`, `coins_1000` products banao |

### 5. Push Notifications

| # | File / Location | Action |
|---|-----------------|--------|
| 1 | `mobile/src/App.tsx` | Push token register on app start |
| 2 | `mobile/src/services/notificationService.ts` (new) | Permission + token + handler logic |
| 3 | Firebase FCM | `google-services.json` + backend push send |

### 6. Testing

| # | File / Location | Action |
|---|-----------------|--------|
| 1 | `server/__tests__/` (new folder) | Auth, match, chat unit/integration tests |
| 2 | `.github/workflows/test.yml` (new) | CI pipeline — push par tests auto run |

---

## Summary — Pehle Kya, Baad Mein Kya

| Order | Task | Kyun Pehle |
|-------|------|------------|
| 1 | Profile sync | Chhota kaam, user experience fix |
| 2 | Server deploy + HTTPS | Bina iske app live nahi ho sakti |
| 3 | EAS build + Play Store | Users ko app milni chahiye |
| 4 | Real payments | Revenue ke liye |
| 5 | Push notifications | User retention |
| 6 | Automated tests | Launch se pehle bugs pakadne ke liye |
| 7 | Admin dashboard | Internal moderation |
| 8 | Video fix | Nice-to-have |
| 9 | CI/CD | Long-term maintenance |

---

*TalkieNest Implementation Road Map — July 2026*
