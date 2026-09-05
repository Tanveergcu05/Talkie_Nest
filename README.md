# TalkieNest

**TalkieNest** ek ephemeral social chat app hai jahan users strangers ke saath match hote hain, 90-second timer ke andar chat karte hain, aur phir **Agree (Safe Zone)** ya **Skip** choose karte hain. Privacy, timed sessions, pseudonymous Talkie IDs, aur virtual coins economy par focus hai.

## Quick Start

```bash
# Dependencies install karein
npm install

# Environment configure karein
cp .env.example .env

# Database + Redis (optional — bina Docker ke bhi in-memory mode chalta hai)
npm run docker:up
npm run db:migrate

# Server + web prototype start karein
npm run dev

# Mobile app (alag terminal mein)
cd mobile && npm install && npm start

# Ya dono ek saath
npm run app
```

Server: `http://localhost:3000`

## Project Structure

```
Talkie_Nest/
├── server/          # Node.js + Express + Socket.io backend
├── mobile/          # Expo React Native app (primary client)
├── src/             # Vite + React web UI prototype (mock data)
├── scripts/         # PowerShell dev tooling (Android USB, adb)
├── docs/            # Complete documentation
└── docker-compose.yml
```

## Tech Stack

| Layer | Technology |
|-------|------------|
| Backend | Node.js, TypeScript, Express 4, Socket.io 4 |
| Database | PostgreSQL 16 |
| Cache / Queues | Redis 7 |
| Auth | JWT + scrypt password hashing |
| AI | Google Gemini (`gemini-2.0-flash`) with simulated fallback |
| Mobile | Expo SDK 57, React Native 0.86 |
| Web prototype | React 19, Vite 6, Tailwind CSS 4 |

## Documentation

**Complete technical documentation:**

| File | Format |
|------|--------|
| [TalkieNest-Complete-Documentation.pdf](TalkieNest-Complete-Documentation.pdf) | PDF |
| [TalkieNest-Complete-Documentation.docx](TalkieNest-Complete-Documentation.docx) | Word (DOCX) |

**Complete workflow documentation (A to Z + use case diagrams):**

| File | Format |
|------|--------|
| [TalkieNest-Workflow-Documentation.pdf](TalkieNest-Workflow-Documentation.pdf) | PDF |
| [TalkieNest-Workflow-Documentation.docx](TalkieNest-Workflow-Documentation.docx) | Word (DOCX) |
| [TalkieNest-Workflow-Documentation.md](TalkieNest-Workflow-Documentation.md) | Markdown (source) |

Regenerate: `npm run docs:all` (both) · `npm run docs:workflow` (workflow only)

| Document | Description |
|----------|-------------|
| [Setup Guide](docs/SETUP.md) | Installation, environment, development workflows |
| [Architecture](docs/ARCHITECTURE.md) | System design, modules, data flow |
| [API Reference](docs/API.md) | REST endpoints aur Socket.io events |
| [Database Schema](docs/DATABASE.md) | Tables, migrations, Redis keys |
| [Mobile App](docs/MOBILE.md) | Expo app structure, networking, screens |
| [User Flows](docs/USER-FLOWS.md) | Features, matching, chat, coins |
| [Deployment](docs/DEPLOYMENT.md) | Production build aur hosting |
| [Production Readiness](docs/PRODUCTION-READINESS.md) | Verified launch status (Phases 1–9) |

## Key Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Backend server + Vite web prototype |
| `npm run app` | Server + mobile Expo concurrently |
| `npm run phone` | Native Android build via USB |
| `npm run phone:app` | Server + USB Expo |
| `npm run verify:dry-run` | **Phase 11** — production dry-run gate |
| `npm run verify:deploy` | **Phase 12** — final deployment gate |
| `npm run verify:deploy:full` | Phase 12 + full dry-run chain |
| `npm run validate:deploy` | Deploy scripts, SSL, backup, CI workflow |
| `npm run verify:go-live` | **Phase 10** — go-live gate (QA + ship) |
| `npm run verify:go-live:full` | Phase 10 + production boot smoke |
| `npm run validate:qa` | Deploy scripts, smoke coverage, Play listing |
| `npm run smoke:test:prod` | Live URL smoke (`-- --url https://api...`) |
| `npm run verify:ship` | **Phase 9** — unified ship gate (all phases) |
| `npm run verify:ship:full` | Phase 9 + production boot smoke |
| `npm run validate:ship` | Git secrets + nginx/SSL/Docker infra |
| `npm run verify:mobile` | **Phase 8** — mobile/EAS/Play Store release gate |
| `npm run verify:mobile:full` | Phase 8 + Phase 7 backend gate |
| `npm run validate:mobile` | EAS config, IAP parity, store assets |
| `npm run verify:release` | **Phase 7** — CI/CD + Dockerfile validation |
| `npm run verify:release:full` | Phase 7 + Phase 6 launch gate |
| `npm run validate:workflows` | Prevent ci.yml/deploy.yml/Dockerfile drift |
| `npm run verify:launch` | **Phase 6** — full launch gate (manifest + lint + test + build) |
| `npm run verify:launch:full` | Launch gate + production boot + API smoke |
| `npm run build` | Production build (Vite + esbuild) |
| `npm run verify:prod-bundle` | Bundle does not sync-load Vite at startup |
| `npm run verify:bundle` | Production bundle boots (`/health`) |
| `npm run validate:audit` | npm audit gate (runtime deps) |
| `npm run validate:production-env` | `.env.production` consistency check |
| `npm run dry-run:prod` | Full local production dry run (Docker) |
| `npm run start` | Production server (`dist/server.cjs`) |
| `npm run docker:prod` | Full production stack (Postgres + Redis + API) |
| `npm run deploy:prod` | Build + deploy via Docker (Windows) |
| `npm run mobile:eas:production` | EAS Android AAB for Play Store |
| `npm run mobile:eas:submit` | Submit AAB to Google Play |
| `npm run db:migrate` | PostgreSQL migrations apply karein |
| `npm run docker:up` | Postgres + Redis containers start (dev) |

## Clients

- **`mobile/`** — Primary Expo/React Native app, fully wired to backend API
- **`server/`** — Production API + Socket.IO (deploy via Docker or PM2)
- **`src/`** — Web UI prototype (Google AI Studio origin); mock matching only in prototype mode

**Launch status:** Code and deploy tooling are ready; live hosting + Play Console are still required. See [Production Readiness](docs/PRODUCTION-READINESS.md).

## License

Private project.
