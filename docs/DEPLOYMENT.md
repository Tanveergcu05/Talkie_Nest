# Deployment

TalkieNest production deploy guide — Docker, HTTPS, Nginx, mobile config.

---

## Quick Start (Docker — recommended)

```bash
# 1. Copy and edit production env
cp .env.production.example .env.production
# Fill JWT_SECRET, ADMIN_KEY, POSTGRES_PASSWORD, APP_URL, CORS_ORIGIN

# 2. Deploy full stack (Postgres + Redis + API)
npm run deploy:prod          # Windows
# npm run deploy:prod:sh     # Linux/macOS

# Or manually:
npm run build
npm run docker:prod
```

**Health check:** `http://localhost:3000/health`

**With HTTPS (Nginx):**
```bash
# Place certs in deploy/nginx/certs/fullchain.pem + privkey.pem
npm run docker:prod:nginx
```

---

## What Is Included (Phase 2 Complete)

| Item | File / Command |
|------|----------------|
| Dockerfile | `Dockerfile` |
| Production compose | `docker-compose.prod.yml` |
| Env template | `.env.production.example` |
| Nginx + SSL config | `deploy/nginx/nginx.conf` |
| Health endpoint | `GET /health`, `GET /api/health` |
| Deploy scripts | `scripts/deploy-production.ps1`, `.sh` |
| PM2 config | `ecosystem.config.cjs` |
| Mobile HTTPS config | `mobile/src/config.ts`, `serverHost.production.example.json` |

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
| `POSTGRES_PASSWORD` | Strong DB password |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string |
| `APP_URL` | Public URL e.g. `https://api.yourdomain.com` |
| `CORS_ORIGIN` | Allowed origins (comma-separated) |
| `TRUST_PROXY` | `true` when behind Nginx |

Generate secrets:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

---

## Docker Services

| Service | Port | Purpose |
|---------|------|---------|
| `app` | 3000 | Node.js API + Socket.io |
| `postgres` | internal | PostgreSQL 16 |
| `redis` | internal | Redis 7 |
| `nginx` (profile) | 80, 443 | HTTPS reverse proxy |

```bash
npm run docker:prod          # start
npm run docker:prod:down     # stop
npm run docker:prod:nginx    # start with HTTPS proxy
```

---

## HTTPS / Nginx

1. Point DNS `api.yourdomain.com` → server IP
2. Get SSL certs (Let's Encrypt):
   ```bash
   certbot certonly --standalone -d api.yourdomain.com
   cp /etc/letsencrypt/live/api.yourdomain.com/fullchain.pem deploy/nginx/certs/
   cp /etc/letsencrypt/live/api.yourdomain.com/privkey.pem deploy/nginx/certs/
   ```
3. Edit `deploy/nginx/nginx.conf` — set `server_name`
4. Run: `npm run docker:prod:nginx`

Socket.io WebSocket upgrade is configured in Nginx.

---

## Mobile App — Production API

**Option A — Expo env (recommended for EAS builds):**
```bash
# mobile/.env.production
EXPO_PUBLIC_API_URL=https://api.yourdomain.com
```

**Option B — serverHost.json:**
Copy `mobile/src/serverHost.production.example.json` → `serverHost.json`:
```json
{
  "host": "api.yourdomain.com",
  "port": 443,
  "useHttps": true
}
```

**Android:** Set `"usesCleartextTraffic": false` in `mobile/app.json` when using HTTPS.

---

## Security Checklist

- [x] Production rejects weak `JWT_SECRET` / `ADMIN_KEY`
- [x] Production requires PostgreSQL + Redis (no in-memory fallback)
- [x] CORS configurable via `CORS_ORIGIN`
- [x] Trust proxy for Nginx
- [x] Rate limiting on auth routes
- [ ] Redis password in production (set `REDIS_URL=redis://:pass@host:6379`)
- [ ] Database backups
- [ ] Monitoring / Sentry

---

## Scaling

| Concern | Solution |
|---------|----------|
| Multiple server instances | Redis adapter for Socket.io |
| Database | Managed Postgres + connection pool |
| Match queue | Already in Redis |

---

## Troubleshooting

```bash
# App logs
docker compose -f docker-compose.prod.yml logs -f app

# Health
curl http://localhost:3000/health

# Rebuild after code changes
npm run docker:prod
```
