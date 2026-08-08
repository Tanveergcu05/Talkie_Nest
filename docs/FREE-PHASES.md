# TalkieNest — Free Phases (Paid se pehle)

**Goal:** Paisa kharch kiye baghair app test + polish complete karo.  
**Already done (skip):** Expo account, EAS project, Firebase, FCM V1, preview APK build.

**Preview APK:** https://expo.dev/accounts/adeel90/projects/talkienest/builds/7a6f124a-aeb8-4016-b1b8-856791ea6032

---

## FREE Phase F1 — Device install + basic smoke (1–2 hours)

**Cost:** $0 · **Needs:** Physical Android phone

| # | Task | Done? |
|---|------|-------|
| 1 | Phone pe APK download/install (Unknown sources allow) | ☐ |
| 2 | App open → register / login | ☐ |
| 3 | Explore → notification permission allow | ☐ |
| 4 | Profile update save | ☐ |
| 5 | Start match / chat (local ya jo API set ho) | ☐ |

**Pass:** App crash nahi karti, login + explore chaltee hai.

---

## FREE Phase F2 — Push notification test (1–2 hours)

**Cost:** $0 · **Needs:** 2 accounts (2 phones better, ya 1 phone + 1 emulator online)

| # | Task | Done? |
|---|------|-------|
| 1 | User A: app open, login, Explore pe raho | ☐ |
| 2 | User B: login, push permission ON, phir app band / background | ☐ |
| 3 | A se B ko chat invite bhejo | ☐ |
| 4 | B ke phone pe notification aaye | ☐ |
| 5 | Notification tap → sahi screen open | ☐ |

**Pass:** Offline/background user ko invite notification milti hai.

**Note:** Preview APK mein API URL abhi placeholder ho sakti hai (`api.yourdomain.com`). Agar invite server tak nahi jaati, pehle **F3** (local server) chalao.

---

## FREE Phase F3 — Local production dry-run (2–4 hours)

**Cost:** $0 · **Needs:** Docker Desktop (free) + PC

| # | Task | Command / note | Done? |
|---|------|----------------|-------|
| 1 | Docker Desktop install + running | docker.com | ☐ |
| 2 | Root pe dry-run | `npm run dry-run:prod` | ☐ |
| 3 | Smoke test | `npm run smoke:test` | ☐ |
| 4 | Mobile `.env` / preview: local API URL set (dev build) | e.g. `http://YOUR_PC_LAN_IP:PORT` | ☐ |
| 5 | Phone + PC same WiFi → login/match/chat against local API | ☐ |

**Pass:** Local Docker stack up; smoke test green; phone local API se baat kare.

---

## FREE Phase F4 — Full feature checklist on device (half day)

**Cost:** $0

| # | Feature | Pass? |
|---|---------|-------|
| 1 | Welcome / signup / login / logout | ☐ |
| 2 | Explore tabs (Explore · Profile · Chats) | ☐ |
| 3 | Match queue → chat | ☐ |
| 4 | Chat: text, image, video (agar allow) | ☐ |
| 5 | Gifts / coins UI (test mode OK) | ☐ |
| 6 | Daily reward | ☐ |
| 7 | Block / report | ☐ |
| 8 | Verification upload flow | ☐ |
| 9 | Account deletion UI | ☐ |
| 10 | Privacy / Terms links open | ☐ |

**Pass:** Critical paths crash-free. Bugs list banao (screenshot + steps).

---

## FREE Phase F5 — Bugfix + small polish (as needed)

**Cost:** $0 · Coding only

| # | Item | Priority | Done? |
|---|------|----------|-------|
| 1 | F4 se mile bugs fix | High | ☐ |
| 2 | Timer extension server sync (optional) | Low | ☐ |
| 3 | Missing offline pushes (match/gift) if product wants | Medium | ☐ |
| 4 | Docs / checklist update after fixes | Low | ☐ |

**Skip for now (optional, not launch-block):** Mobile E2E suite, S3 avatars, admin RBAC, web prototype.

---

## FREE Phase F6 — Pre-paid readiness pack (1–2 hours)

**Cost:** $0 · Prepare files for jab paid start ho

| # | Task | Done? |
|---|------|-------|
| 1 | Play Store screenshots (phone se) — 2–8 images | ☐ |
| 2 | Short description + full description draft (EN/UR) | ☐ |
| 3 | Feature graphic / icon already in `mobile/assets` check | ☐ |
| 4 | Confirm IAP product IDs list: `coins_500`, `coins_1200`, `coins_3000` | ☐ |
| 5 | Decide domain name (buy later) | ☐ |
| 6 | Decide VPS provider (Hetzner / DO / etc.) — account later | ☐ |

**Pass:** Paid Phase start karte hi materials ready hon.

---

## After Free → PAID (later, not now)

| Paid Phase | Approx cost |
|------------|-------------|
| P1 Domain + VPS + SSL deploy | ~$15–25 first month |
| P2 Real `EXPO_PUBLIC_API_URL` + production EAS AAB | Free tooling, needs live API |
| P3 Google Play Console + listing + IAP | $25 one-time |
| P4 Internal testing → production | — |
| P5 iOS (optional) | $99/year |

---

## Suggested order (this week)

```
F1 Device install
 → F2 Push test (agar API reach ho)
 → F3 Local Docker dry-run + phone on LAN
 → F4 Full checklist
 → F5 Fix bugs
 → F6 Store assets draft
 → STOP (paid baad mein)
```

**Start now:** Phase **F1** — APK phone pe install.
