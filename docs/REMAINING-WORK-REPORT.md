# TalkieNest — Remaining Work Report

**Date:** July 13, 2026  
**Package:** `com.talkienest.app` · v1.0.0  
**Branch:** `cursor/web-app-screen-navigation`  
**Code status:** Core app ~95% ready · Git push done

---

## Summary

| Category | Remaining | Money needed? |
|----------|-----------|---------------|
| Critical coding (Android launch) | Almost none | No |
| Free accounts & local checks | Few steps | No |
| Live launch (server + Play Store) | Full Phase 12 | Yes |
| iOS App Store release | Code done; accounts pending | Yes ($99/yr) |

**Bottom line:** Coding mostly complete. Launch blockers are **accounts, hosting, and store fees** — not missing features.

---

## A. FREE — Abhi Bina Pese Ke Kar Sakte Ho

### A1. Accounts (0 cost)

| # | Item | Status | How |
|---|------|--------|-----|
| 1 | **Expo / EAS account** | ☐ Pending | [expo.dev/signup](https://expo.dev/signup) → `npx eas login` → `npx eas init` |
| 2 | **EAS_PROJECT_ID** | ☐ Pending | `eas init` ke baad copy → `mobile/.env` |
| 3 | **Firebase project** (free tier) | ☐ Pending | Console → Android app → download `google-services.json` → `mobile/` |
| 4 | **GitHub** | ✅ Done | Code already pushed |

### A2. Local / code checks (0 cost)

| # | Item | Status | Command / note |
|---|------|--------|----------------|
| 5 | **Local production dry-run** | ☐ Pending | `npm run dry-run:prod` (Docker) |
| 6 | **Smoke test (localhost)** | ☐ Pending | After dry-run: `npm run smoke:test` |
| 7 | **iOS receipt verify (code)** | ✅ Done | Server App Store API ready |
| 8 | **Failing tests fix** | ✅ Done | 109 tests passing |
| 9 | **Timer extension server sync** | ☐ Optional polish | Not launch-blocking |
| 10 | **Mobile E2E tests** | ☐ Optional | Nice-to-have, 2–3 days |
| 11 | **CI Postgres for migrations** | ☐ Optional | 7 migration tests currently skipped without DB |

### A3. Free — later scale / polish (not needed for first launch)

| # | Item | Notes |
|---|------|--------|
| 12 | Avatar storage → S3 | Currently base64 in DB |
| 13 | Admin RBAC (roles) | Currently shared `ADMIN_KEY` |
| 14 | Socket.io Redis adapter | Multi-instance scale only |
| 15 | Web prototype (`src/`) production | Mobile is real client; web is demo |

---

## B. PAID — Jis Mein Pesay Lagte Hain

### B1. Must-pay for Android Play Store launch

| # | Item | Approx cost | Why needed |
|---|------|-------------|------------|
| 1 | **Google Play Console** | **$25 one-time** | App listing, AAB upload, internal testing, IAP products |
| 2 | **Domain name** | **~$10–15 / year** | `api.yourdomain.com` + HTTPS for production API |
| 3 | **VPS / cloud server** | **~$5–12 / month** | Hetzner / DigitalOcean / AWS — Docker prod stack |
| 4 | **Google Cloud service account** | Free with Play | Receipt verify + EAS submit (needs Play Console first) |

**Android launch rough total (first month):** ~$40–55  
(then ~$5–12/month hosting + ~$10/year domain)

### B2. Optional paid

| # | Item | Approx cost | Notes |
|---|------|-------------|--------|
| 5 | **Apple Developer Program** | **$99 / year** | Only if publishing on iOS App Store |
| 6 | **Sentry** | Free tier → then paid | Error monitoring (code already supports `SENTRY_DSN`) |
| 7 | **Gemini API** | Free quota → then paid | AI fallback; without key, simulated replies work |
| 8 | **Expo paid plan** | Optional | Only if free build limits run out |

### B3. Paid path — what you still must DO after paying

| # | Task | Depends on |
|---|------|------------|
| 1 | Buy/rent VPS + install Docker | B1.3 |
| 2 | Point domain DNS → VPS | B1.2 |
| 3 | `generate-production-env` + `deploy:full` + SSL | Domain + VPS |
| 4 | Set `EXPO_PUBLIC_API_URL` in EAS secrets | Live HTTPS API |
| 5 | `npm run mobile:eas:production` (AAB) | Expo account (free) + API URL |
| 6 | Play Console: app + screenshots + listing | B1.1 |
| 7 | Create IAP: `coins_500`, `coins_1200`, `coins_3000` | Play Console |
| 8 | `eas:submit` → internal testing | Service account JSON |
| 9 | Device smoke: pay + push + chat | Firebase + live API + AAB |
| 10 | Promote to production track | After internal QA |

---

## C. Feature Status (Quick Matrix)

| Feature | Code | Live / store |
|---------|------|--------------|
| Auth, match, chat, coins, gifts | ✅ | Needs live API |
| Android Play Billing verify | ✅ | Needs Play + service account |
| iOS App Store verify | ✅ | Needs Apple ($99) + key `.p8` |
| Push notifications | ✅ Code | Needs Firebase + EAS_PROJECT_ID |
| Admin dashboard | ✅ | Needs live server |
| Account deletion + legal pages | ✅ | Needs public HTTPS URL |
| Docker / CI / smoke / deploy scripts | ✅ | Needs VPS to run live |
| Play Store public release | ✅ Checklist | Needs $25 + assets + AAB |

---

## D. Recommended Order (Save Money First)

```
Week now (FREE)
  1. Expo account + eas init → EAS_PROJECT_ID
  2. Firebase → google-services.json
  3. npm run dry-run:prod (local)
  4. Optional: timer sync / E2E if you want more polish

When ready to spend (~$40–55)
  5. Domain + VPS
  6. Deploy + HTTPS + smoke:test
  7. Play Console $25
  8. EAS AAB + internal testing
  9. Real payment + push on device
  10. Public release

iOS later (separate)
  11. Apple Developer $99
  12. App Store products + APPLE_* env
  13. TestFlight → App Store
```

---

## E. What Is NOT Blocking You

- ❌ Major feature coding for Android MVP  
- ❌ Docker / deploy scripts (already written)  
- ❌ iOS receipt verification code (done; only Apple account missing)  
- ❌ Tests (109 passing)

---

## F. One-Line Verdict

**Free abhi:** Expo + Firebase + local dry-run.  
**Paisa baad mein:** Domain + VPS + Play Console ($25) → tabhi live users / store.  
**iOS alag budget:** $99/year jab iOS launch karna ho.

---

*Report generated from TalkieNest codebase and Phase 11/12 readiness — July 2026.*
