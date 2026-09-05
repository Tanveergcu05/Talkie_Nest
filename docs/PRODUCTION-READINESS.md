# Production Readiness

**Last updated:** September 2026 (Phases 1–9 hardening)

This document reflects **verified** production readiness after code fixes — not marketing claims.

---

## Summary

| Area | Code status | Live launch |
|------|-------------|-------------|
| Backend + Mobile + Deploy | ✅ Ship-ready (Phases 1–9) | Needs live VPS + Play Console |
| Web admin (`src/` + Vite) | ✅ Dev + static prod | Served from `dist/` in production |
| Docker deploy stack | ✅ Scripts + compose | Needs domain + SSL |
| Play Store public release | ⏳ Not started | $25 + listing assets |

**Honest verdict:** Application **code and deploy tooling are launch-ready**. A **live production environment** (hosting, DNS, HTTPS, store accounts) is still required before real users.

---

## What Was Fixed (Phases 1–9)

### Phase 1 — Production server boot
- Fixed `import.meta.url` crash in `dist/server.cjs` (`moduleRefs.ts`)
- Added `npm run verify:bundle` and CI boot smoke test

### Phase 2 — Redis / Docker deploy
- Auto-inject `REDIS_PASSWORD` into `REDIS_URL` (`redisUrl.ts`)
- Unified `docker compose --env-file .env.production`
- `npm run validate:production-env`

### Phase 3 — Security / dependencies
- Admin key uses timing-safe compare (`secureCompare.ts`)
- npm audit: **23 → 2** vulnerabilities (remaining 2 are **dev-only** docs tools)
- `npm run validate:audit` in CI

### Phase 4 — Production polish
- Vite loaded only via **dynamic import** in development (not at production startup)
- Documentation aligned with actual readiness (this file + README)

### Phase 5 — Socket.IO Redis adapter (multi-instance)
- `@socket.io/redis-adapter` for cross-node Socket.IO events (match, chat, presence)
- Auto-enabled when Postgres+Redis mode (`SOCKET_REDIS_ADAPTER=auto`, default)
- `/health` reports `checks.socketAdapter` (`redis` | `disabled` | `failed`)
- CI boot smoke verifies adapter is active in production mode

### Phase 6 — Launch verification gate
- `npm run verify:launch` — unified gate: manifest + lint + test + audit + build + bundle checks
- `npm run verify:launch:full` — above + production boot with inline API smoke (auth, match, socket)
- `scripts/inline-api-smoke.mjs` shared by CI boot smoke and production smoke tests
- Phase artifact manifest prevents accidental deletion of Phases 1–5 files

### Phase 7 — CI/CD & Docker pipeline
- `deploy.yml` aligned with Phases 1–6 (Node 22, audit, verify:boot, `--env-file .env.production`)
- Docker stack smoke in CI checks `socketAdapter=redis` before API smoke tests
- `Dockerfile` upgraded to **Node 22-alpine** (matches `engines` + CI)
- `npm run validate:workflows` — static gate for workflow/Dockerfile drift
- `npm run verify:release` — Phase 7 manifest + workflow validation

### Phase 8 — Mobile / EAS / Play Store release
- Fixed `eas.json` production profile — missing `EXPO_PUBLIC_API_URL` + legal URLs
- `npm run validate:mobile` — EAS config, package ID, IAP catalog parity, store assets
- Mobile ↔ server product IDs synced check (`coins_500`, `coins_1200`, `coins_3000`)
- Production builds enforce HTTPS API URL + no cleartext traffic
- `npm run verify:mobile` — Phase 8 manifest + mobile release gate

### Phase 9 — Unified ship gate
- `npm run verify:ship` — master manifest (Phases 1–9) + git hygiene + infra + phase gates
- `npm run validate:ship` — nginx/WebSocket proxy, SSL scripts, Docker/PM2, env template, git tracked secrets
- Blocks committing `.env.production`, `google-services.json`, `dist/`, TLS keys
- `npm run verify:ship:full` — above + production boot with Postgres + Redis

### Phase 10 — Go-live / production QA
- `npm run verify:go-live` — Phase 10 master gate (QA automation + Phase 9 ship gate)
- `npm run validate:qa` — deploy scripts, smoke coverage, Play listing, env generator, dry-run wiring
- `npm run smoke:test:prod -- --url https://api.yourdomain.com` — post-deploy live smoke
- `npm run verify:go-live:full` — above + production boot with Postgres + Redis
- CI + deploy workflows run `validate:qa`; dry-run includes Phase 10 step

### Phase 11 — Production build dry run
- `npm run verify:dry-run` — Phase 11 master gate (dry-run automation + Phase 10 manifest)
- `npm run validate:dry-run` — checklist sections A–G, env templates, Docker stack, smoke coverage
- `npm run dry-run:prod` — full local Docker stack (Postgres + Redis + smoke)
- `npm run verify:dry-run:full` — Phase 11 + full go-live gate (lint, test, build)
- `npm run verify:dry-run -- --url http://localhost:3000` — smoke after `docker:prod`
- Manual device QA: `docs/PHASE11-PRODUCTION-QA-CHECKLIST.md` sections C–G

### Phase 12 — Final deployment
- `npm run verify:deploy` — **final gate** (Phases 1–12 manifest + deploy automation)
- `npm run validate:deploy` — deploy scripts, SSL/nginx, backup, CI deploy workflow
- `npm run deploy:full:sh` — Linux VPS deploy + smoke (recommended on server)
- `npm run verify:deploy -- --url https://api.yourdomain.com` — post-deploy live smoke
- Full guide: `docs/PHASE12-DEPLOYMENT.md`

---

## Pre-Launch Checklist

Run locally before paying for hosting:

```bash
npm run verify:deploy        # recommended — Phases 1–12 final deployment gate
npm run dry-run:prod         # Docker stack end-to-end (needs Docker Desktop)
npm run deploy:full:sh       # on VPS after credentials + DNS are set
```

Or Phase 11 only (local dry run):

```bash
npm run verify:dry-run       # Phases 1–11 dry-run gate
npm run verify:dry-run:full  # + full go-live gate (lint, test, build)
```

Or Phase 10 only:

```bash
npm run verify:go-live       # Phases 1–10 go-live gate
npm run verify:go-live:full  # + production boot (Postgres + Redis)
```

Or Phase 9 only (without QA automation):

```bash
npm run verify:ship          # all phases quick gate (no Phase 10 QA rules)
npm run verify:ship:full     # + production boot (Postgres + Redis)
```

Or step-by-step:

```bash
npm run lint
npm test
npm run validate:audit
npm run build
npm run verify:prod-bundle
npm run verify:bundle
```

With Docker Desktop:

```bash
npm run dry-run:prod
```

Before public release:

| # | Task |
|---|------|
| 1 | `npm run env:generate -- --domain api.yourdomain.com` |
| 2 | Fill Firebase, Play Billing, optional Sentry in `.env.production` |
| 3 | `npm run deploy:full` or `npm run docker:prod` |
| 4 | HTTPS: `npm run ssl:setup:sh` + `npm run docker:prod:nginx` |
| 5 | EAS: set `EXPO_PUBLIC_API_URL` + production AAB |
| 6 | Play Console: listing, IAP products, internal testing |

---

## Verification Commands

| Command | Purpose |
|---------|---------|
| `npm run verify:deploy` | **Phase 12** — final deployment gate (all phases) |
| `npm run verify:deploy:full` | Phase 12 + full dry-run chain |
| `npm run validate:deploy` | Deploy scripts, SSL, backup, CI workflow |
| `npm run verify:dry-run` | **Phase 11** — production dry-run gate |
| `npm run verify:dry-run:full` | Phase 11 + full go-live gate |
| `npm run validate:dry-run` | Checklist, env templates, Docker, smoke coverage |
| `npm run verify:go-live` | **Phase 10** — go-live gate (QA + ship) |
| `npm run verify:go-live:full` | Phase 10 + production boot smoke |
| `npm run validate:qa` | Deploy scripts, smoke, Play listing, dry-run checks |
| `npm run smoke:test:prod` | Live URL smoke (`-- --url https://api...`) |
| `npm run verify:ship` | **Phase 9** — unified ship gate (all phases) |
| `npm run verify:ship:full` | Phase 9 + production boot smoke |
| `npm run validate:ship` | Git hygiene + nginx/SSL/Docker/PM2 checks |
| `npm run verify:mobile` | **Phase 8** — mobile/EAS/Play Store readiness |
| `npm run verify:mobile:full` | Phase 8 + Phase 7 backend release gate |
| `npm run validate:mobile` | EAS + package ID + IAP parity + store assets |
| `npm run verify:release` | **Phase 7** — CI/CD + Dockerfile alignment gate |
| `npm run verify:release:full` | Phase 7 + Phase 6 launch gate |
| `npm run validate:workflows` | Check ci.yml, deploy.yml, Dockerfile for drift |
| `npm run verify:launch` | **Phase 6** — full code gate (manifest + lint + test + build) |
| `npm run verify:launch:full` | Above + production boot + inline API smoke |
| `npm run verify:bundle` | Production bundle boots (dev/memory OK) |
| `npm run verify:boot` | Full prod boot (needs Postgres + Redis) |
| `npm run verify:prod-bundle` | Bundle does not sync-load Vite |
| `npm run validate:production-env` | `.env.production` consistency |
| `npm run validate:audit` | No high vulns in runtime deps |
| `npm run dry-run:prod` | End-to-end Docker dry run |

---

## Clients (accurate descriptions)

| Client | Role |
|--------|------|
| **`mobile/`** | Primary user app — Expo/React Native, wired to backend API |
| **`server/`** | Production API, match queue, chat, billing, admin API |
| **`src/`** | Web UI prototype + admin dashboard; **mock matching in dev prototype**, real admin routes via API |

---

## Known Non-Blockers (optional later)

- Avatar storage on S3 (currently base64 in DB)
- Admin RBAC (shared `ADMIN_KEY` today)
- 2 high npm audit items in `html-to-docx` (docs generation only, not in Docker image)

### Multi-instance scaling

With Phase 5, you can run multiple app replicas behind a load balancer:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --scale app=3
```

Requirements:
- Sticky sessions **not** required for Socket.IO (Redis adapter handles pub/sub)
- All replicas share the same `DATABASE_URL`, `REDIS_URL`, and secrets
- Keep `SOCKET_REDIS_ADAPTER=auto` (default) — set `off` only for single-node debugging

---

## CI Pipeline (current)

```
validate:workflows → lint → test → validate:audit → build → verify:prod-bundle → verify:boot (+ inline API smoke)
deploy.yml: quality-gate → docker stack smoke (--env-file .env.production)
```

Equivalent local commands:
- `npm run verify:release` (workflows)
- `npm run verify:launch:full` (with Postgres + Redis)

See `.github/workflows/ci.yml`.
