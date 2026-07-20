import express from 'express';

import path from 'path';

import { createServer } from 'http';

import { Server } from 'socket.io';

import cors from 'cors';

import { createServer as createViteServer } from 'vite';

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
import legalRoutes from './routes/legal.js';

import { globalErrorHandler } from './middleware/errors.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { httpLogger } from './middleware/httpLogger.js';
import { logger } from './logging/logger.js';
import { markServerReady } from './logging/startup.js';

import { setupSockets } from './sockets/index.js';

import { registerIo } from './sockets/io.js';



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



  registerIo(io);



  app.use(requestIdMiddleware);
  app.use(httpLogger);
  app.use(cors(corsOptions));

  app.use(express.json({ limit: '20mb' }));



  app.use(healthRoutes);
  app.use(legalRoutes);

  app.use('/api/auth', authRoutes);

  app.use('/api/match', matchRoutes);

  app.use('/api/coins', coinRoutes);

  app.use('/api/chat', chatRoutes);

  app.use('/api/admin', adminRoutes);

  app.use('/api', (_req, res, next) => {
    if (_req.path === '/' || _req.path === '') return next();
    res.status(404).json({ error: 'Not found' });
  });

  setupSockets(io);

  if (env.nodeEnv !== 'production') {

    const vite = await createViteServer({

      server: { middlewareMode: true, hmr: { server: httpServer } },

      appType: 'spa',

    });

    app.use(vite.middlewares);

  } else {

    const distPath = path.join(process.cwd(), 'dist');

    app.use(express.static(distPath));

    app.get('*', (_req, res) => {

      res.sendFile(path.join(distPath, 'index.html'));

    });

  }

  app.use(globalErrorHandler);

  markServerReady();

  return { app, httpServer, io };

}



export async function startServer() {

  const { httpServer } = await createAppServer();



  const shutdown = (signal: string) => {

    logger.info({ signal }, 'Shutdown signal received');

    httpServer.close(() => process.exit(0));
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
    }, 'TalkieNest server running');

  });

}

