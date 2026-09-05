# TalkieNest production image — multi-stage build (Node 22, Phases 1–7)
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

RUN addgroup -S talkienest && adduser -S talkienest -G talkienest

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server/db/migrations ./server/db/migrations
# IAP / FCM keys are injected at runtime via env JSON or mounted volumes
# (GOOGLE_PLAY_SERVICE_ACCOUNT_JSON, APPLE_PRIVATE_KEY, FIREBASE_SERVICE_ACCOUNT_PATH).

USER talkienest

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1

CMD ["node", "dist/server.cjs"]
