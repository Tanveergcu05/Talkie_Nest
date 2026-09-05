import type { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';

import { env } from '../config/env.js';
import {
  shouldEnableSocketRedisAdapter,
  type SocketRedisAdapterMode,
} from '../config/socketAdapter.js';
import { logger } from '../logging/logger.js';
import { useMemoryStore } from '../store/memory.js';

export type SocketAdapterStatus = 'disabled' | 'redis' | 'failed';

let adapterStatus: SocketAdapterStatus = 'disabled';
let pubClient: Redis | null = null;
let subClient: Redis | null = null;

export function getSocketAdapterStatus(): SocketAdapterStatus {
  return adapterStatus;
}

function adapterClients(): Redis[] {
  return [pubClient, subClient].filter((c): c is Redis => c !== null);
}

async function closeAdapterClients(): Promise<void> {
  const clients = adapterClients();
  pubClient = null;
  subClient = null;
  await Promise.all(
    clients.map(async (client) => {
      try {
        if (client.status === 'ready' || client.status === 'connect') {
          await client.quit();
        } else {
          client.disconnect();
        }
      } catch {
        client.disconnect();
      }
    }),
  );
}

export async function attachSocketRedisAdapter(io: Server): Promise<void> {
  const mode: SocketRedisAdapterMode = env.socketRedisAdapter;

  if (!shouldEnableSocketRedisAdapter({ mode, useMemoryStore })) {
    adapterStatus = 'disabled';
    logger.info({ mode, useMemoryStore }, 'Socket.IO Redis adapter disabled');
    return;
  }

  pubClient = new Redis(env.redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    lazyConnect: true,
  });
  subClient = pubClient.duplicate();

  try {
    await Promise.all([pubClient.connect(), subClient.connect()]);
    await Promise.all([pubClient.ping(), subClient.ping()]);
    io.adapter(createAdapter(pubClient, subClient));
    adapterStatus = 'redis';
    logger.info({ mode }, 'Socket.IO Redis adapter attached');
  } catch (err) {
    await closeAdapterClients();
    adapterStatus = 'failed';
    const message = 'Socket.IO Redis adapter failed to connect';
    if (mode === 'on' || env.nodeEnv === 'production') {
      throw new Error(message, { cause: err });
    }
    logger.warn({ err, mode }, `${message} — continuing with in-process adapter`);
  }
}

export async function disconnectSocketRedisAdapter(): Promise<void> {
  if (adapterStatus === 'redis') {
    logger.info('Closing Socket.IO Redis adapter clients');
  }
  await closeAdapterClients();
  if (adapterStatus !== 'failed') {
    adapterStatus = 'disabled';
  }
}
