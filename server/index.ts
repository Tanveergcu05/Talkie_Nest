import express from 'express';
import path from 'path';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { createServer as createViteServer } from 'vite';
import { env } from './config/env.js';
import { runMigrations } from './db/migrate.js';
import { initStorage } from './store/memory.js';
import { useMemoryStore } from './store/memory.js';
import authRoutes from './routes/auth.js';
import matchRoutes from './routes/match.js';
import coinRoutes from './routes/coins.js';
import chatRoutes from './routes/chat.js';
import { setupSockets } from './sockets/index.js';
import { registerIo } from './sockets/io.js';

export async function createAppServer() {
  await initStorage();
  if (!useMemoryStore) {
    try { await runMigrations(); } catch (err) {
      console.warn('Migration warning:', (err as Error).message);
    }
  }

  const app = express();
  const httpServer = createServer(app);

  const io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    transports: ['websocket', 'polling'],
  });

  registerIo(io);

  app.use(cors());
  app.use(express.json({ limit: '15mb' }));

  app.use('/api/auth', authRoutes);
  app.use('/api/match', matchRoutes);
  app.use('/api/coins', coinRoutes);
  app.use('/api/chat', chatRoutes);

  setupSockets(io);

  if (env.nodeEnv !== 'production') {
    // HMR on same httpServer — avoids port 24678 conflicts with leftover processes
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
  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${env.port}`);
  });
}
