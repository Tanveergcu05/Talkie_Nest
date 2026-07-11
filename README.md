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

## Key Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Backend server + Vite web prototype |
| `npm run app` | Server + mobile Expo concurrently |
| `npm run phone` | Native Android build via USB |
| `npm run phone:app` | Server + USB Expo |
| `npm run build` | Production build (Vite + esbuild) |
| `npm run start` | Production server (`dist/server.cjs`) |
| `npm run docker:prod` | Full production stack (Postgres + Redis + API) |
| `npm run deploy:prod` | Build + deploy via Docker (Windows) |
| `npm run mobile:eas:production` | EAS Android AAB for Play Store |
| `npm run mobile:eas:submit` | Submit AAB to Google Play |
| `npm run db:migrate` | PostgreSQL migrations apply karein |
| `npm run docker:up` | Postgres + Redis containers start (dev) |

## Clients

- **`mobile/`** — Production-ready React Native app, fully wired to backend
- **`src/`** — Web UI prototype (Google AI Studio origin); mock matching only, no real API

## License

Private project.
