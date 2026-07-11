# TalkieNest — Quick Reference

**Kaunsa Kaam Kahan Se Shuru Karein**

Report date: July 10, 2026

---

## 1. Profile Sync

| # | File / Location | Action |
|---|-----------------|--------|
| 1 | `server/routes/auth.ts` | `PATCH /api/auth/me` route add karo |
| 2 | `server/services/authService.ts` | `updateUserProfile()` function likho |
| 3 | `mobile/src/services/authApi.ts` | `updateProfile()` API call add karo |
| 4 | `mobile/src/components/ExploreScreen.tsx` | Save button ko server se connect karo |

---

## 2. Server Deploy

| # | File / Location | Action |
|---|-----------------|--------|
| 1 | `Dockerfile` (new, root folder) | Node app container image banao |
| 2 | `.env` (production) | JWT, DB, Redis, API keys set karo |
| 3 | `docker-compose.yml` | Postgres + Redis containers start karo |
| 4 | Cloud VPS + Nginx + SSL | Domain, HTTPS, WebSocket proxy setup karo |

---

## 3. Mobile Production

| # | File / Location | Action |
|---|-----------------|--------|
| 1 | `mobile/eas.json` (new) | EAS build profiles configure karo |
| 2 | `mobile/app.json` | `usesCleartextTraffic: false`, version bump |
| 3 | `mobile/src/serverHost.json` | Production API URL set karo |
| 4 | Google Play Console | AAB upload, listing, internal testing |

---

## 4. Real Payments

| # | File / Location | Action |
|---|-----------------|--------|
| 1 | `mobile/src/components/CoinsScreen.tsx` | Google Play purchase UI + flow |
| 2 | `server/routes/coins.ts` | `POST /api/coins/verify-purchase` endpoint |
| 3 | Google Play In-App Products | `coins_500`, `coins_1000` products banao |

---

## 5. Push Notifications

| # | File / Location | Action |
|---|-----------------|--------|
| 1 | `mobile/src/App.tsx` | Push token register on app start |
| 2 | `mobile/src/services/notificationService.ts` (new) | Permission + token + handler logic |
| 3 | Firebase FCM | `google-services.json` + backend push send |

---

## 6. Testing

| # | File / Location | Action |
|---|-----------------|--------|
| 1 | `server/__tests__/` (new folder) | Auth, match, chat unit/integration tests |
| 2 | `.github/workflows/test.yml` (new) | CI pipeline — push par tests auto run |

---

*TalkieNest Quick Reference — July 2026*
