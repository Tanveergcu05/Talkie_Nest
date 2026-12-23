# Deployment

TalkieNest production deploy guide — Docker, HTTPS, Nginx, mobile, Play Store.

**Production readiness (verified):** [PRODUCTION-READINESS.md](./PRODUCTION-READINESS.md)  
**Full Phase 12 checklist:** [PHASE12-DEPLOYMENT.md](./PHASE12-DEPLOYMENT.md)

Before paying for hosting, run locally:

```bash
npm run verify:deploy        # Phases 1–12 final gate (recommended)
npm run dry-run:prod         # full Docker stack dry run
npm run verify:deploy:full   # + full dry-run / go-live chain
```

---

## Quick Start (Docker — recommended)

```bash
# 1. Generate production env (random secrets)
node scripts/generate-production-env.mjs --domain api.yourdomain.com
# Edit GOOGLE_PLAY_SERVICE_ACCOUNT_PATH, SENTRY_DSN, etc.

# 2. Full deploy (build + Docker + smoke tests)
npm run deploy:full          # Windows
# npm run deploy:full:sh     # Linux/macOS VPS

# Or step-by-step:
cp .env.production.example .env.production   # manual copy alternative
npm run deploy:prod
npm run smoke:test
```

**Health check:** `http://localhost:3000/health`

**With HTTPS (Nginx):**
```bash
sudo bash scripts/setup-ssl.sh api.yourdomain.com   # Linux VPS
npm run docker:prod:nginx
```

---

## What Is Included (Phase 12 Complete)

| Item | File / Command |
|------|----------------|
| Dockerfile | `Dockerfile` |
| Production compose | `docker-compose.prod.yml` |
| Env template | `.env.production.example` |
| Env generator | `scripts/generate-production-env.mjs` |
| Nginx template + SSL | `deploy/nginx/nginx.conf.template`, `scripts/setup-ssl.sh` |
| Health endpoints | `GET /health`, `/ready`, `/live`, `/api/health` |
| Deploy scripts | `scripts/deploy-full-production.sh`, `deploy-production.ps1` |
| Smoke tests | `scripts/smoke-test-production.mjs` |
| DB backup | `scripts/backup-database.sh` |
| CI/CD | `.github/workflows/deploy.yml` |
| PM2 config | `ecosystem.config.cjs` |
| Mobile env template | `mobile/.env.production.example` |
| EAS profiles | `mobile/eas.json` |
| Phase 12 guide | `docs/PHASE12-DEPLOYMENT.md` |

---

## Production Build (without Docker)

```bash
npm run build          # dist/ + migrations copy
npm run db:migrate     # requires Postgres running
NODE_ENV=production npm start
```

Or with PM2:
```bash
npm run build
NODE_ENV=production pm2 start ecosystem.config.cjs --env production
```

---

## Environment Variables

See `.env.production.example`. **Required in production:**

| Variable | Description |
|----------|-------------|
| `JWT_SECRET` | 32+ char random string |
| `ADMIN_KEY` | Admin API key (16+ chars) |
| `DOCUMENT_ENCRYPTION_KEY` | 32+ char random string. Encrypts chats and media. Never change it; keep a copy apart from the backups |
| `POSTGRES_PASSWORD` | Strong DB password |
| `REDIS_PASSWORD` | Strong Redis password |
| `REDIS_URL` | `redis://:PASSWORD@redis:6379` (Docker) |
| `DATABASE_URL` | PostgreSQL connection string (PM2/bare-metal) |
| `APP_URL` | Public URL e.g. `https://api.yourdomain.com` |
| `API_DOMAIN` | Domain for Nginx SSL setup |
| `CORS_ORIGIN` | Allowed origins (comma-separated) |
| `TRUST_PROXY` | `true` when behind Nginx |
| `SOCKET_REDIS_ADAPTER` | `auto` (default), `on`, or `off` — cross-node Socket.IO via Redis |

Generate secrets:
```bash
node scripts/generate-production-env.mjs --domain api.yourdomain.com
```

---

## Docker Services

| Service | Port | Purpose |
|---------|------|---------|
| `app` | 3000 | Node.js API + Socket.io |
| `postgres` | internal | PostgreSQL 16 |
| `redis` | internal | Redis 7 (password optional) |
| `nginx` (profile) | 80, 443 | HTTPS reverse proxy |

```bash
npm run docker:prod          # start
npm run docker:prod:down     # stop
npm run docker:prod:nginx    # start with HTTPS proxy
```

### Multi-instance (horizontal scaling)

When running more than one `app` replica, Socket.IO uses the Redis adapter (Phase 5) so events reach clients on any node:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --scale app=3
```

- Keep `SOCKET_REDIS_ADAPTER=auto` (default)
- All replicas must share `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `DOCUMENT_ENCRYPTION_KEY`, and `ADMIN_KEY`
- Verify: `GET /health` should show `"socketAdapter":"redis"`

---

## HTTPS / Nginx

1. Point DNS `api.yourdomain.com` → server IP
2. Get SSL certs:
   ```bash
   sudo bash scripts/setup-ssl.sh api.yourdomain.com
   ```
3. Nginx auto-configured: `node scripts/configure-nginx.mjs --domain api.yourdomain.com`
4. Run: `npm run docker:prod:nginx`

Socket.io WebSocket upgrade is configured in Nginx.

---

## Mobile App — Production API

**EAS secrets (recommended):**
```bash
npx eas secret:create --name EXPO_PUBLIC_API_URL --value https://api.yourdomain.com
```

**Or** copy `mobile/.env.production.example` → `mobile/.env.production`

**Build & submit:**
```bash
npm run mobile:eas:production   # signed AAB
npm run mobile:eas:submit         # Play Store internal track
```

---

## Smoke Tests

```bash
npm run smoke:test                                    # localhost
npm run smoke:test -- --url https://api.yourdomain.com
```

Tests: health, legal pages, auth, match, push token, payments, chat API, Socket.io.

---

## Database Backup

```bash
npm run backup:db:sh
# Schedule: 0 2 * * * cd /path/to/talkienest && bash scripts/backup-database.sh
```

---

## Security Checklist

- [x] Production rejects weak `JWT_SECRET` / `ADMIN_KEY`
- [x] Production requires PostgreSQL + Redis (no in-memory fallback)
- [x] Migration failure blocks production startup
- [x] CORS configurable via `CORS_ORIGIN`
- [x] Trust proxy for Nginx
- [x] Rate limiting on auth routes
- [x] Redis password support in docker-compose
- [x] Database backup scripts
- [ ] Monitoring / Sentry (set `SENTRY_DSN` in `.env.production`)

---

## Troubleshooting

```bash
# App logs
docker compose -f docker-compose.prod.yml logs -f app

# Health
curl http://localhost:3000/health

# Full smoke test
npm run smoke:test

# Rebuild after code changes
npm run deploy:full:sh
```

---

## Phase 11 — Production Dry Run

Full manual QA checklist: [`docs/PHASE11-PRODUCTION-QA-CHECKLIST.md`](PHASE11-PRODUCTION-QA-CHECKLIST.md)

```bash
npm run validate:deploy                               # Phase 12 automation (CI runs this)
npm run verify:deploy                                   # manifest + prior phase checks
npm run env:generate -- --domain api.yourdomain.com   # create .env.production
npm run validate:production                           # secrets + EAS + build
npm run dry-run:prod                                  # Docker stack test (Windows)
npm run verify:dry-run -- --url http://localhost:3000 # smoke after docker:prod
npm run mobile:eas:preview                            # Android preview APK (requires eas login)
```
