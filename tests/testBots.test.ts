/** The pretend users for local testing: they chat through the normal API and stay away from live servers. */
import http from 'http';
import type { AddressInfo } from 'net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { requireTestServer, TestBots } from '../scripts/test-bots.js';
import healthRoutes from '../server/routes/health.js';
import {
  app, baseUrl, connect, joinRoom, newUser, prepareServices, resetClients, saw, startStack, stopStack, waitFor,
} from './helpers/stack.js';

const ready = await prepareServices();

/** Answers like Groq, or like a live server's /health. */
async function fakeServer(status: number, body: unknown): Promise<{ url: string; requests: any[]; close: () => void }> {
  const requests: any[] = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => { raw += d; }).on('end', () => {
      if (raw) requests.push(JSON.parse(raw));
      res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, requests, close: () => server.close() };
}

describe('where test bots may run', () => {
  it('refuses the internet and every production server', async () => {
    await expect(requireTestServer('https://api.talkienest.com')).rejects.toThrow('home network');
    await expect(requireTestServer('http://10.evil.com')).rejects.toThrow('home network');
    for (const checks of [{ environment: 'production' }, {}]) {
      const live = await fakeServer(200, { checks });
      await expect(requireTestServer(live.url)).rejects.toThrow('production');
      live.close();
    }
  });
});

describe.skipIf(!ready)('test bots', () => {
  let bots: TestBots | null = null;
  const start = (extra = {}) => {
    bots = new TestBots({ base: baseUrl(), pace: 0, probeMs: 200, log: () => {}, ...extra });
    void bots.run();
  };
  beforeAll(async () => {
    app.use(healthRoutes);
    await startStack();
  });
  beforeEach(resetClients);
  afterEach(() => bots?.stop());
  afterAll(stopStack);

  async function meetBot() {
    const user = await newUser();
    const socket = await connect(user);
    socket.emit('join_queue');
    await waitFor(() => saw(socket, 'match_found').length > 0, 'a bot');
    const { data } = saw(socket, 'match_found')[0];
    await joinRoom(socket, data.roomId);
    return { socket, roomId: data.roomId as string, peer: data.peer as { id: string; name: string } };
  }
  const texts = (socket: Awaited<ReturnType<typeof connect>>) => saw(socket, 'new_message').map((e) => e.data.text as string);

  it('meets a searcher, talks, continues, and serves the next person as somebody new', async () => {
    start();
    const first = await meetBot();
    first.socket.emit('send_message', { roomId: first.roomId, text: 'chai ya coffee?' });
    await waitFor(() => texts(first.socket).length > 0, 'a reply');
    first.socket.emit('decision', { roomId: first.roomId, decision: 'agree' });
    await waitFor(() => saw(first.socket, 'session_locked').length > 0, 'the bot to continue');

    const second = await meetBot();
    expect(second.peer.id).not.toBe(first.peer.id);
  });

  it('uses the model, and tells the truth when somebody asks', async () => {
    const groq = await fakeServer(200, { choices: [{ message: { content: 'Bilkul, chai hamesha ☕' } }] });
    start({ groqKey: 'test', groqUrl: groq.url });
    const { socket, roomId } = await meetBot();
    socket.emit('send_message', { roomId, text: 'chai pasand hai?' });
    await waitFor(() => texts(socket).includes('Bilkul, chai hamesha ☕'), 'the reply of the model');
    expect(groq.requests[0].messages.at(-1)).toEqual({ role: 'user', content: 'chai pasand hai?' });
    socket.emit('send_message', { roomId, text: 'are you a bot?' });
    await waitFor(() => texts(socket).some((t) => t.includes('test bot')), 'an honest answer');
    groq.close();
  });

  it('keeps talking when the free limit of the model is used up', async () => {
    const groq = await fakeServer(429, {});
    start({ groqKey: 'test', groqUrl: groq.url });
    const { socket, roomId } = await meetBot();
    socket.emit('send_message', { roomId, text: 'movie dekhi?' });
    await waitFor(() => texts(socket).length > 0, 'a fixed reply');
    groq.close();
  });
});
