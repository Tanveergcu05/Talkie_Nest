# TalkieNest production-release report

Evaluated against **actual release/production configuration** (`NODE_ENV=production` Vite+esbuild, `mobile/eas.json` production profile, `.env.production.example`, Docker production compose). This Cloud Agent environment does **not** have a filled `.env.production`, Expo login, Redis, or a physical device.

Do not treat CI green as store-ready.

PRODUCTION BUILD: PASS (server web bundle + `dist/server.cjs` only — not a mobile AAB)

---

## Build result

| Artifact | Command | Result |
|----------|---------|--------|
| Production web + API bundle | `NODE_ENV=production npm run build` | **PASS** — Vite production client (`dist/index.html` + hashed CSS/JS + logo asset), `dist/server.cjs`, migrations copied. Known esbuild `import.meta` CJS warnings (handled via `moduleRefs`). |
| Production bundle gate | `npm run verify:prod-bundle` | **PASS** — Vite not loaded at server init |
| EAS production AAB | `npm run mobile:eas:production` | **NOT RUN** — `eas whoami` is Not logged in; no `EXPO_TOKEN`; `mobile/google-services.json` absent |
| Docker production image | `docker compose -f docker-compose.prod.yml build` | **NOT RUN** — Docker not installed in this environment |
| Production process launch | `npm run verify:boot` (`NODE_ENV=production`, `dist/server.cjs`) | **FAIL** — process exited: `database "talkienest" does not exist`; Redis not running. Log: `Production requires PostgreSQL and Redis`. |

Web production JS was inspected: no `localhost` and no `yourdomain` strings in the hashed client bundle. That only proves the **web mockup** bundle, not the Expo store app.

---

## Tests result

| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | PASS |
| `npx vitest run` | PASS after this report is committed (one test required this file) |
| `npm run validate:audit` | PASS — 2 high remain on **dev-only** `html-to-docx` / `image-size` |
| `npm run validate:mobile` / `validate:eas` | PASS with warnings: production API is still `https://api.yourdomain.com` |
| `npm run validate:secrets` | PASS (templates gitignored; real secrets not present) |
| `npm run validate:workflows` | PASS |
| `npm run validate:production-env` | **FAIL** — missing `.env.production` |
| Production inline API smoke (`verify:boot`) | **NOT COMPLETE** — server never became healthy |

Automated unit/integration tests use `NODE_ENV=test` and in-memory store. They are **not** a substitute for production-mode API + mobile journeys.

---

## Critical user journeys

Status: **not proven on production config**.

| Journey | Automated | Production/release evidence |
|---------|-----------|------------------------------|
| Register / login (display name + policy password) | Unit + CI boot smoke (when Postgres+Redis exist in CI) | Local production boot **did not start** |
| Session restore / restart | Code paths exist; no production process | **Not verified** |
| Match → chat → message | Unit/integration only | **Not verified** on live HTTPS API |
| Coins IAP (Play) | Unit mocks | No Play service account; no store AAB |
| Push notifications | Unit mocks | No `google-services.json`; no device |
| Verification / camera permissions | Code + store permission strings | **Not verified** on device |
| Navigation / assets | Web production build includes logo + CSS/JS | Mobile splash/icon not exercised |
| Offline / background | Not run | **Not verified** |

Physical-device checklist remains empty (`docs/DEVICE-TEST-CHECKLIST.md` lives on PR #17, not this `main`-based branch). This branch does **not** claim those rows passed.

---

## Known limitations

1. **EAS production `EXPO_PUBLIC_API_URL` is `https://api.yourdomain.com`** — a placeholder. A store build with this value would have **no usable API host** (client treats `yourdomain.com` as dead).
2. **No `.env.production`** — JWT, CORS HTTPS origin, DB/Redis passwords, and `APP_URL` are not set for a real domain.
3. **No production AAB/APK** in this environment.
4. **No Firebase `google-services.json`** and **no Play billing service account** — Phone Auth, FCM, and receipt verify cannot ship.
5. **Production server did not launch** here (missing `talkienest` database + Redis).
6. **Sentry DSN unset** — production process logged `Sentry disabled`.
7. **`__DEV__` IAP simulation, OTP test codes, and AdMob test unit IDs** exist in source; they must stay behind `__DEV__` / store variant. They were **not** executed in a release APK in this run.
8. Debug plugin `withEmbeddedDebugBundle.js` is omitted when `APP_VARIANT` is production/preview (`app.config.ts`). Not proven via an actual EAS production binary.

---

## Remaining warnings

- EAS production and iOS submit still use placeholder Apple ID / API URL (`validate:mobile`).
- `mobile/src/serverHost.json` bakes LAN `192.168.100.120` HTTP — ignored for store builds (`IS_STORE_BUILD`), but dangerous if a non-store binary is shipped by mistake.
- EAS **preview** profile uses `http://192.168.100.120:3000` (cleartext). Production profile sets `usesCleartextTraffic: false` via `isProduction`.
- Dev-only npm audit highs: `html-to-docx` → `image-size`.
- esbuild `import.meta` warnings in CJS server bundle.
- AI fallback is on when `GEMINI_API_KEY` is empty (simulated replies) — acceptable only if product intends that in production.

---

## Remaining risks

- Shipping the current EAS production env would point users at a non-existent API.
- IAP could be charged without server-side verify if Play credentials stay unset.
- Production boot currently hard-fails without Postgres+Redis (correct), so a misconfigured VPS will not silently use memory store — good — but this environment never demonstrated a healthy production `/health`.
- No live HTTPS endpoint was smoke-tested (`verify:go-live --url` not used; no real domain).
- Sensitive log redaction exists (`server/logging/sanitize.ts`) and is unit-tested; **not** proven against a production log drain.

---

## Release recommendation

**Blockers (evaluated from release config files, not from debug mode):**

- No `.env.production` — production secrets and live HTTPS origins are not configured
- EAS production `EXPO_PUBLIC_API_URL` is not a live HTTPS API (`https://api.yourdomain.com`)
- `mobile/google-services.json` missing — production FCM / Phone Auth cannot ship
- Play billing service account JSON missing — production IAP verify cannot run
- No production AAB/APK artifact in this environment (EAS production build not run)

Until those are fixed **and** `NODE_ENV=production` boot + a store AAB + device journeys succeed, TalkieNest must not be treated as release-ready.

RELEASE RECOMMENDATION: NOT READY
