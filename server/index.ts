import express from 'express';

import path from 'path';

import { createServer } from 'http';

import { Server } from 'socket.io';

import cors from 'cors';

import { env, getCorsOrigins } from './config/env.js';

import { runMigrations } from './db/migrate.js';

import { initStorage } from './store/memory.js';

import { useMemoryStore } from './store/memory.js';

import authRoutes from './routes/auth.js';

import matchRoutes from './routes/match.js';

import coinRoutes from './routes/coins.js';

import chatRoutes from './routes/chat.js';

import adminRoutes from './routes/admin.js';

import healthRoutes from './routes/health.js';
import mediaRoutes from './routes/media.js';
import legalRoutes from './routes/legal.js';
import { inviteApiRoutes, invitePageRoutes } from './routes/invites.js';
import appConfigRoutes from './routes/appConfig.js';

import { globalErrorHandler } from './middleware/errors.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { httpLogger } from './middleware/httpLogger.js';
import { logger } from './logging/logger.js';
import { startDataRetention } from './services/dataRetention.js';
import { markServerReady } from './logging/startup.js';

import { setupSockets } from './sockets/index.js';

import { registerIo } from './sockets/io.js';
import { attachSocketRedisAdapter, disconnectSocketRedisAdapter } from './sockets/redisAdapter.js';



export async function createAppServer() {

  await initStorage();

  if (!useMemoryStore) {

    try {
      await runMigrations();
    } catch (err) {
      if (env.nodeEnv === 'production') {
        logger.error({ err }, 'Migration failed — refusing to start in production');
        throw err;
      }
      logger.warn({ err }, 'Migration warning');
    }

  } else if (env.nodeEnv === 'production') {

    throw new Error('Production startup failed: PostgreSQL and Redis are required');

  }



  const app = express();

  const httpServer = createServer(app);



  if (env.trustProxy) {

    app.set('trust proxy', 1);

  }



  const corsOrigins = getCorsOrigins();

  const corsOptions = corsOrigins === true

    ? { origin: true }

    : {
        origin: corsOrigins,
        credentials: true,
        methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Admin-Key', 'X-Request-Id'],
      };



  const io = new Server(httpServer, {

    cors: {

      origin: corsOrigins === true ? '*' : corsOrigins,

      methods: ['GET', 'POST'],

      allowedHeaders: ['Content-Type', 'Authorization'],

    },

    transports: ['websocket', 'polling'],

  });

  await attachSocketRedisAdapter(io);

  registerIo(io);



  app.use(requestIdMiddleware);
  app.use(httpLogger);
  app.use(cors(corsOptions));

  // Before the JSON parsers: an upload is the file itself, whatever type it claims.
  app.use(mediaRoutes);

  // Photos inside JSON: ID card pictures and profile photos. Everything else is small.
  const largeJson = express.json({ limit: '20mb' });
  app.use(['/api/auth/verify', '/api/auth/me', '/api/coins/send-media', '/api/coins/send-image'], largeJson);
  app.use(express.json({ limit: '200kb' }));



  app.use(healthRoutes);
  app.use(legalRoutes);

  app.use('/api/app', appConfigRoutes);

  app.use('/api/auth', authRoutes);

  app.use('/api/match', matchRoutes);

  app.use('/api/coins', coinRoutes);

  app.use('/api/invites', inviteApiRoutes);
  app.use(invitePageRoutes);

  app.use('/api/chat', chatRoutes);

  // ID cards and private chats: never in a cache, a search engine or somebody else's frame.
  app.use(['/admin', '/api/admin'], (_req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "frame-ancestors 'none'",
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });
  app.use('/api/admin', adminRoutes);

  app.use('/api', (_req, res, next) => {
    if (_req.path === '/' || _req.path === '') return next();
    res.status(404).json({ error: 'Not found' });
  });

  setupSockets(io, httpServer);

  // Local-only: share Wi-Fi testing APK to phones on the same LAN
  if (env.nodeEnv !== 'production') {
    const apkFile = path.join(process.cwd(), 'TalkieNest-wifi.apk');
    app.get('/download/TalkieNest-wifi.apk', (_req, res) => {
      res.download(apkFile, 'TalkieNest-wifi.apk', (err) => {
        if (err && !res.headersSent) {
          res.status(404).type('text').send('TalkieNest-wifi.apk not found. Build it first.');
        }
      });
    });
    app.get(['/download', '/download/'], (_req, res) => {
      res.type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>TalkieNest APK</title>
<style>
body{font-family:system-ui,sans-serif;margin:0;padding:2rem;background:#fffaf9;color:#1f2937}
a.btn{display:inline-block;margin-top:1rem;padding:1rem 1.4rem;background:#e11d48;color:#fff;text-decoration:none;border-radius:12px;font-weight:700}
p{line-height:1.5;color:#4b5563}
</style></head><body>
<h1>TalkieNest install</h1>
<p>Tap below to download the test app, then install it. Invited by a friend? Open their link again afterwards.</p>
<a class="btn" href="/download/TalkieNest-wifi.apk">Download TalkieNest-wifi.apk</a>
</body></html>`);
    });
  } else {
    // "Invite friends" in the app shares this address.
    app.get('/download', (_req, res) => res.redirect(env.androidStoreUrl));
  }

  if (env.nodeEnv !== 'production') {

    const { createServer: createViteServer } = await import('vite');

    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: { server: httpServer } },

      appType: 'spa',

    });

    app.use(vite.middlewares);

  } else {

    const distPath = path.join(process.cwd(), 'dist', 'public');
    app.use(express.static(distPath, { index: false }));
    app.get(['/admin', '/admin/*'], (_req, res) => { res.sendFile(path.join(distPath, 'index.html')); });
    // The rest of the website is a prototype with made-up people, for development only.
    app.get('/', (_req, res) => res.redirect('/download'));
    app.use((_req, res) => { res.status(404).json({ error: 'Not found' }); });
  }

  app.use(globalErrorHandler);

  startDataRetention();

  markServerReady();

  return { app, httpServer, io };

}



export async function startServer() {

  const { httpServer, io } = await createAppServer();



  const shutdown = (signal: string) => {

    logger.info({ signal }, 'Shutdown signal received');

    // Apps reconnect to the next server by themselves; users who don't are offline within a minute.
    void io.close()
      .then(() => new Promise((r) => setTimeout(r, 500)))
      .then(() => disconnectSocketRedisAdapter())
      .finally(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000);

  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));

  process.on('SIGINT', () => shutdown('SIGINT'));



  httpServer.listen(env.port, '0.0.0.0', () => {

    logger.info({
      port: env.port,
      nodeEnv: env.nodeEnv,
      appUrl: env.appUrl || undefined,
      storage: useMemoryStore ? 'in-memory (dev)' : 'PostgreSQL + Redis',
      socketAdapter: useMemoryStore ? 'disabled' : env.socketRedisAdapter,
    }, 'TalkieNest server running');
    if (!env.adminKey) {
      logger.warn('The admin panel is off. Set your own ADMIN_KEY in .env to open it.');
    }

  });

}

