import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'http';
import { Server } from 'socket.io';
import { io as ioc, type Socket } from 'socket.io-client';
import { setupSockets } from '../../server/sockets/index.js';
import { createAppChecker, registerUser } from '../helpers/appFactory.js';
import { memoryStore } from '../../server/store/memory.js';
import { ACCOUNT_RESTRICTED_MESSAGE } from '../../server/services/accountService.js';

function connectClient(url: string, auth?: Record<string, unknown>, extra?: { timeout?: number }): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = ioc(url, {
      auth,
      transports: ['websocket'],
      reconnection: false,
      timeout: extra?.timeout ?? 3000,
    });
    const onError = (err: Error) => {
      socket.close();
      reject(err);
    };
    socket.once('connect', () => {
      socket.off('connect_error', onError);
      resolve(socket);
    });
    socket.once('connect_error', onError);
  });
}

describe('API QA: Socket.IO', () => {
  const app = createAppChecker();
  let httpServer: http.Server;
  let io: Server;
  let url = '';

  beforeAll(async () => {
    httpServer = http.createServer(app);
    io = new Server(httpServer, { cors: { origin: '*' } });
    setupSockets(io);
    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    url = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    io.close();
    await new Promise<void>((resolve, reject) => {
      httpServer.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('401-equivalent: missing token is rejected', async () => {
    await expect(connectClient(url)).rejects.toThrow(/unauthorized/i);
  });

  it('401-equivalent: invalid token is rejected', async () => {
    await expect(connectClient(url, { token: 'not-a-jwt' })).rejects.toThrow(/invalid token/i);
  });

  it('403-equivalent: flagged account is rejected without leaking internals', async () => {
    const { token, user } = await registerUser(app, 'Sock Flagged');
    memoryStore.setFlagged(user.id, true);
    await expect(connectClient(url, { token })).rejects.toThrow(ACCOUNT_RESTRICTED_MESSAGE);
  });

  it('success: authed socket connects and stays up after malformed events', async () => {
    const { token } = await registerUser(app, 'Sock Ok');
    const socket = await connectClient(url, { token });
    expect(socket.connected).toBe(true);

    const errors: Array<{ error?: string }> = [];
    socket.on('error_message', (payload) => errors.push(payload));

    socket.emit('join_room');
    socket.emit('join_room', { roomId: 99 });
    socket.emit('send_message', 'not-an-object');
    socket.emit('typing');
    socket.emit('decision', null);
    socket.emit('send_gift');

    await new Promise((r) => setTimeout(r, 80));
    expect(socket.connected).toBe(true);
    expect(errors.some((e) => typeof e?.error === 'string' && e.error.length > 0)).toBe(true);
    expect(JSON.stringify(errors)).not.toMatch(/ECONNREFUSED|postgres|stack|password authentication/i);

    socket.emit('join_queue');
    const queueEvent = await new Promise<string | null>((resolve) => {
      socket.once('queue_waiting', () => resolve('waiting'));
      socket.once('match_found', () => resolve('matched'));
      setTimeout(() => resolve(null), 800);
    });
    expect(queueEvent).toBeTruthy();

    socket.close();
  });

  it('connection failure to a closed port does not hang', async () => {
    await expect(
      connectClient('http://127.0.0.1:9', { token: 'x' }, { timeout: 400 }),
    ).rejects.toThrow();
  });
});
