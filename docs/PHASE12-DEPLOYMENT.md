# Phase 12 — Deployment (Final)

**Goal:** Code 100% deploy-ready — aap sirf credentials, domain, aur cloud server set karke launch karein.

**Automated validation:**
```bash
npm run validate:deploy         # Phase 12 — deployment automation (recommended first)
npm run verify:deploy           # Phase 12 — full manifest + prior phases
npm run validate:dry-run        # Phase 11 — dry-run automation
npm run verify:dry-run          # Phase 11 — dry-run gate
npm run validate:qa             # Phase 10 — go-live QA automation
npm run verify:go-live          # Phase 10 — QA + ship gate
npm run verify:ship             # Phase 9 — ship gate
npm run validate:production     # secrets + EAS + build
npm run dry-run:prod            # Docker stack dry run (Phase 11)
npm run deploy:full             # full deploy + smoke tests (Windows)
npm run deploy:full:sh          # Linux/macOS VPS deploy + smoke
```

**After VPS deploy (live smoke):**
```bash
npm run verify:deploy -- --url https://api.yourdomain.com
npm run smoke:test:prod -- --url https://api.yourdomain.com
```

---

## Step 1 — Cloud Server / VPS Select

| Provider | Spec (minimum) | Monthly | Notes |
|----------|----------------|---------|-------|
| **Hetzner CX22** | 2 vCPU, 4 GB RAM | ~€4 | Best value EU |
| **DigitalOcean** | 2 GB droplet | ~$12 | Simple UI |
| **AWS Lightsail** | 2 GB | ~$10 | AWS ecosystem |
| **Vultr** | 2 GB | ~$10 | Global regions |

**Requirements:**
- Ubuntu 22.04 LTS (recommended)
- Docker + Docker Compose v2
- Ports **80**, **443**, **22** open
- 20 GB+ SSD

**VPS setup (one-time):**
```bash
# On fresh Ubuntu VPS
sudo apt update && sudo apt install -y docker.io docker-compose-v2 git certbot
sudo usermod -aG docker $USER
git clone <your-repo-url> talkienest && cd talkienest
```

---

## Step 2 — PostgreSQL + Redis Production Setup

Docker Compose handles both automatically (`docker-compose.prod.yml`).

```bash
# Generate production env with random secrets
node scripts/generate-production-env.mjs --domain api.yourdomain.com

# Edit credentials:
#   GOOGLE_PLAY_SERVICE_ACCOUNT_PATH
#   GEMINI_API_KEY (optional)
#   SENTRY_DSN (recommended)
nano .env.production
```

**Verify Redis password matches:**
```
REDIS_PASSWORD=your-strong-password
REDIS_URL=redis://:your-strong-password@redis:6379
```

---

## Step 3 — Domain + HTTPS

1. **DNS:** `api.yourdomain.com` → VPS public IP (A record)
2. **SSL certs:**
   ```bash
   sudo bash scripts/setup-ssl.sh api.yourdomain.com
   ```
3. **Nginx config** (auto-generated from domain):
   ```bash
   node scripts/configure-nginx.mjs --domain api.yourdomain.com
   ```
4. **Start with HTTPS:**
   ```bash
   npm run docker:prod:nginx
   ```

**Verify:**
```bash
curl https://api.yourdomain.com/health
curl https://api.yourdomain.com/ready
```

---

## Step 4 — Server Deploy

```bash
npm run deploy:full:sh    # Linux VPS — build + start + smoke tests
```

Or step-by-step:
```bash
npm run build
npm run docker:prod
npm run smoke:test -- --url http://localhost:3000
```

**Logs:**
```bash
docker compose -f docker-compose.prod.yml logs -f app
```

**Database backup (schedule daily):**
```bash
npm run backup:db:sh
# Crontab: 0 2 * * * cd /path/to/talkienest && bash scripts/backup-database.sh
```

---

## Step 5 — Database Migrations

Migrations run **automatically on app startup** (9 SQL files in `server/db/migrations/`).

Manual run:
```bash
npm run db:migrate
```

**Production:** Migration failure **blocks startup** (server refuses to start with broken schema).

---

## Step 6 — Health Endpoint Verify

| Endpoint | Purpose |
|----------|---------|
| `GET /live` | Liveness (process alive) |
| `GET /ready` | Readiness (DB + Redis + startup complete) |
| `GET /health` | Full health check |
| `GET /api/health` | Alias |

**Automated smoke test (all endpoints + auth + payments + socket):**
```bash
npm run smoke:test -- --url https://api.yourdomain.com
```

---

## Step 7 — Mobile Production API URL

**EAS secrets (recommended):**
```bash
cd mobile
npx eas login
npx eas init
npx eas secret:create --name EXPO_PUBLIC_API_URL --value https://api.yourdomain.com
npx eas secret:create --name EXPO_PUBLIC_PRIVACY_POLICY_URL --value https://api.yourdomain.com/privacy-policy
npx eas secret:create --name EXPO_PUBLIC_TERMS_OF_SERVICE_URL --value https://api.yourdomain.com/terms-of-service
```

**Or copy mobile env:**
```bash
cp mobile/.env.production.example mobile/.env.production
# Edit EXPO_PUBLIC_API_URL and EAS_PROJECT_ID
```

---

## Step 8 — EAS Signed AAB

**Prerequisites:**
- `mobile/google-services.json` (Firebase — push notifications)
- `mobile/store/google-play-service-account.json` (Play submit + receipt verify)
- EAS account linked

```bash
npm run mobile:eas:setup          # guided setup
npm run mobile:eas:production     # signed AAB for Play Store
```

Output: signed `.aab` uploaded to EAS — download or auto-submit.

---

## Step 9 — Play Store Internal Testing

```bash
npm run mobile:eas:submit         # upload to internal track
```

**Play Console checklist:** `mobile/store/submit-checklist.md`

| Item | Action |
|------|--------|
| Developer account | $25 one-time fee |
| Package name | `com.talkienest.app` |
| IAP products | `coins_500`, `coins_1200`, `coins_3000` |
| License testers | Add Gmail for sandbox purchases |
| Internal testers | Add team emails |

**eas.json** submit track: `internal` (change to `production` when ready).

---

## Step 10 — Payment + Push + Chat Smoke Test

Run on **real device** with internal testing build:

| Feature | Test |
|---------|------|
| **Auth** | Register → login → profile loads |
| **Match** | Join queue → match with user or AI fallback |
| **Chat** | Send text message via Socket.io |
| **Push** | Background app → receive invite notification |
| **Payment** | Buy `coins_500` → coins credited once (no duplicate) |

**Server-side automated checks:**
```bash
npm run smoke:test -- --url https://api.yourdomain.com
```

---

## Step 11 — Production Release

1. Server live with HTTPS ✓
2. Smoke tests pass ✓
3. Internal testing verified on 2+ devices ✓
4. Play Console: promote internal → closed → open → production
5. Update `eas.json` submit track: `"track": "production"`
6. Monitor: Sentry, `docker compose logs`, `/health`

---

## Quick Reference — All Commands

| Command | Purpose |
|---------|---------|
| `npm run validate:deploy` | Phase 12 automation (CI runs this) |
| `npm run verify:deploy` | manifest + Phases 10–11 checks |
| `node scripts/generate-production-env.mjs --domain api.example.com` | Create `.env.production` |
| `npm run deploy:full:sh` | Full server deploy + smoke |
| `sudo bash scripts/setup-ssl.sh api.example.com` | Let's Encrypt SSL |
| `npm run docker:prod:nginx` | Start with HTTPS proxy |
| `npm run smoke:test -- --url https://api.example.com` | All API smoke tests |
| `npm run backup:db:sh` | PostgreSQL backup |
| `npm run mobile:eas:production` | Build signed AAB |
| `npm run mobile:eas:submit` | Upload to Play Store internal |

---

## CI/CD

GitHub Actions (`.github/workflows/deploy.yml`):
- Typecheck + unit tests on every push/PR
- Docker production stack + smoke tests on Ubuntu

---

## What You Must Provide (cannot be automated)

| Item | Where |
|------|-------|
| Domain name + DNS | Your registrar |
| VPS / cloud server | Hetzner, DO, AWS, etc. |
| Firebase `google-services.json` | Firebase Console |
| Play service account JSON | Google Cloud Console |
| Play Console app + IAP products | Google Play Console |
| EAS account + project ID | expo.dev |
| `GEMINI_API_KEY` (optional) | Google AI Studio |
| `SENTRY_DSN` (recommended) | sentry.io |

Code, Docker, scripts, health checks, migrations, EAS profiles, and smoke tests are **100% ready**.
