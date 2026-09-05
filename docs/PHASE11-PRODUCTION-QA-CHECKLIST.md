# Phase 11 — Production Build Dry Run & Manual QA Checklist

**Goal:** Sirf credentials aur URLs set karke production artifacts bana sakain — bina code change ke.

**Automated pre-check:**
```bash
npm run validate:dry-run       # Phase 11 — dry-run automation (recommended first)
npm run verify:dry-run         # Phase 11 — manifest + QA + go-live manifest
npm run validate:qa            # Phase 10 — deploy/smoke/listing automation
npm run verify:go-live         # Phase 10 — full go-live gate
npm run verify:ship            # Phase 9 — ship gate (subset)
npm run validate:production    # gitignore + EAS + build
npm run dry-run:prod           # full Docker stack dry run (Windows)
npm run deploy:full            # deploy + smoke (after credentials set)
# npm run dry-run:prod:sh      # Linux/macOS
```

---

## A. Pre-flight (credentials & templates)

| # | Check | Command / action | Done |
|---|--------|------------------|------|
| A1 | Root env template exists | `cp .env.production.example .env.production` | ☐ |
| A2 | Mobile env template exists | `cp mobile/.env.production.example mobile/.env.production` | ☐ |
| A3 | `JWT_SECRET` ≥ 32 chars, random | `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` | ☐ |
| A4 | `ADMIN_KEY` ≥ 16 chars, random | same as above | ☐ |
| A5 | `POSTGRES_PASSWORD` strong | set in `.env.production` | ☐ |
| A6 | `CORS_ORIGIN` = real HTTPS origin(s) | e.g. `https://api.yourdomain.com` | ☐ |
| A7 | `APP_URL` = public API URL | matches DNS / Nginx | ☐ |
| A8 | Secrets gitignored | `npm run validate:secrets` | ☐ |
| A9 | No secrets in git | `git status` — no `.env.production`, `google-services.json`, service account JSON | ☐ |

---

## B. Server — Docker production stack

| # | Check | Command / action | Done |
|---|--------|------------------|------|
| B1 | Production build succeeds | `npm run build` | ☐ |
| B2 | Docker image builds | `docker compose -f docker-compose.prod.yml build app` | ☐ |
| B3 | Stack starts (Postgres + Redis + App) | `npm run docker:prod` | ☐ |
| B4 | Health OK | `curl http://localhost:3000/health` → `"healthy":true` | ☐ |
| B5 | Ready probe | `curl http://localhost:3000/ready` → 200 | ☐ |
| B6 | API health | `curl http://localhost:3000/api/health` → 200 | ☐ |
| B7 | DB migrations applied | check app logs: no migration errors | ☐ |
| B8 | Production mode — no in-memory fallback | stop Postgres → `/health` degraded/503 (optional stress test) | ☐ |
| B9 | Privacy policy live | `GET /privacy-policy` returns HTML | ☐ |
| B10 | Terms live | `GET /terms-of-service` returns HTML | ☐ |

**Logs if failing:**
```bash
docker compose -f docker-compose.prod.yml logs app
docker compose -f docker-compose.prod.yml logs postgres
docker compose -f docker-compose.prod.yml logs redis
```

**Teardown:**
```bash
npm run docker:prod:down
```

---

## C. HTTPS / Nginx (production server)

| # | Check | Done |
|---|--------|------|
| C1 | SSL certs in `deploy/nginx/certs/` | ☐ |
| C2 | `server_name` updated in `deploy/nginx/nginx.conf` | ☐ |
| C3 | `npm run docker:prod:nginx` starts nginx profile | ☐ |
| C4 | `https://api.yourdomain.com/health` returns 200 | ☐ |
| C5 | WebSocket upgrade works (Socket.io connect from app) | ☐ |

---

## D. EAS & Android build

| # | Check | Command / action | Done |
|---|--------|------------------|------|
| D1 | EAS config valid | `npm run validate:eas` | ☐ |
| D2 | EAS CLI logged in | `cd mobile && npx eas whoami` | ☐ |
| D3 | Project initialized | `EAS_PROJECT_ID` set (from `eas init`) | ☐ |
| D4 | `google-services.json` in `mobile/` (not committed) | copy from Firebase console | ☐ |
| D5 | EAS secrets set | `EXPO_PUBLIC_API_URL`, privacy/terms URLs | ☐ |
| D6 | Preview APK build | `npm run mobile:eas:preview` | ☐ |
| D7 | Install preview APK on real device | internal distribution link | ☐ |
| D8 | App reaches production API | login / online count works | ☐ |
| D9 | Production AAB build | `npm run mobile:eas:production` | ☐ |
| D10 | `usesCleartextTraffic: false` on store builds | automatic via `app.config.ts` | ☐ |

**EAS secrets (from `mobile/`):**
```bash
eas secret:create --name EXPO_PUBLIC_API_URL --value https://api.YOURDOMAIN.com
eas secret:create --name EXPO_PUBLIC_PRIVACY_POLICY_URL --value https://api.YOURDOMAIN.com/privacy-policy
eas secret:create --name EXPO_PUBLIC_TERMS_OF_SERVICE_URL --value https://api.YOURDOMAIN.com/terms-of-service
```

---

## E. Core app flows (manual — preview APK vs prod API)

| # | Flow | Done |
|---|------|------|
| E1 | Register new account | ☐ |
| E2 | Login / logout | ☐ |
| E3 | Profile photo upload | ☐ |
| E4 | Match queue → matched chat | ☐ |
| E5 | Send/receive messages (real-time) | ☐ |
| E6 | AI chat fallback (if Gemini not set) | ☐ |
| E7 | Coins / billing (license tester) | ☐ |
| E8 | Push notification token registers (if FCM configured) | ☐ |
| E9 | Report / block user | ☐ |
| E10 | App background → foreground reconnect | ☐ |

---

## F. Admin & security

| # | Check | Done |
|---|--------|------|
| F1 | Admin API requires `X-Admin-Key` | ☐ |
| F2 | Rate limiting on auth endpoints | ☐ |
| F3 | Weak `JWT_SECRET` / `ADMIN_KEY` rejected at startup | ☐ |
| F4 | `CORS_ORIGIN` enforced in production | ☐ |

---

## G. Play Store submit (when ready)

See `mobile/store/submit-checklist.md` for full store listing steps.

| # | Check | Done |
|---|--------|------|
| G1 | `store/google-play-service-account.json` in place (gitignored) | ☐ |
| G2 | `npm run mobile:eas:submit` or manual AAB upload | ☐ |
| G3 | Internal testing track — testers can install | ☐ |

---

## Phase 11 complete when

- [ ] `.env.production.example` + `mobile/.env.production.example` complete
- [ ] `npm run validate:dry-run` passes
- [ ] `npm run validate:production` passes
- [ ] `npm run dry-run:prod` passes (Docker + health)
- [ ] `npm run validate:eas` passes
- [ ] Preview APK built and tested on device
- [ ] All sections A–E checked for your environment
- [ ] **No code changes needed** — only credentials, URLs, Firebase, and Play Console setup

---

## Quick reference

| Artifact | Command |
|----------|---------|
| Server Docker stack | `npm run docker:prod` |
| Android preview APK | `npm run mobile:eas:preview` |
| Android production AAB | `npm run mobile:eas:production` |
| Full dry run | `npm run dry-run:prod` |
| Dry-run gate | `npm run verify:dry-run` |
| Dry-run automation | `npm run validate:dry-run` |
