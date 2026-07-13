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

import { setupSockets } from './sockets/index.js';

import { registerIo } from './sockets/io.js';



export async function createAppServer() {

  await initStorage();

  if (!useMemoryStore) {

    try { await runMigrations(); } catch (err) {

      console.warn('Migration warning:', (err as Error).message);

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
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Admin-Key'],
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



  app.use(cors(corsOptions));

  app.use(express.json({ limit: '15mb' }));



  app.use(healthRoutes);
  app.use(legalRoutes);

  app.use('/api/auth', authRoutes);

  app.use('/api/match', matchRoutes);

  app.use('/api/coins', coinRoutes);

  app.use('/api/chat', chatRoutes);

  app.use('/api/admin', adminRoutes);



  setupSockets(io);

  app.use(globalErrorHandler);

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



  return { app, httpServer, io };

}



export async function startServer() {

  const { httpServer } = await createAppServer();



  const shutdown = (signal: string) => {

    console.log(`${signal} received — shutting down`);

    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000);

  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));

  process.on('SIGINT', () => shutdown('SIGINT'));



  httpServer.listen(env.port, '0.0.0.0', () => {

    console.log(`TalkieNest server running (${env.nodeEnv}) on port ${env.port}`);

    if (env.appUrl) console.log(`APP_URL: ${env.appUrl}`);

    console.log(`Storage: ${useMemoryStore ? 'in-memory (dev)' : 'PostgreSQL + Redis'}`);

  });

}


