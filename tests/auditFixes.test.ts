import { describe, it, expect, beforeAll } from 'vitest';
import jwt from 'jsonwebtoken';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore, setUseMemoryStoreForTests } from '../server/store/memory.js';
import { deleteMessage, markViewOnceRead } from '../server/services/chatService.js';
import { verifyToken } from '../server/middleware/auth.js';
import { env } from '../server/config/env.js';
import { createAppChecker, api, registerUser } from './helpers/appFactory.js';

beforeAll(() => {
  setUseMemoryStoreForTests(true);
});

describe('audit fixes — authz, coins, auth', () => {
  const app = createAppChecker();

  it('C1 GET /lookup/:talkieId is gone', async () => {
    const { token } = await registerUser(app, 'Lookup Closer');
    const res = await api(app, 'GET', '/api/match/lookup/TN-ABCDE-M', { token });
    expect(res.status).toBe(410);
  });

  it('C7 delete for everyone is sender-only', async () => {
    const a = memoryStore.register({
      fullName: 'Del A', age: 22, gender: 'Male', interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
    const b = memoryStore.register({
      fullName: 'Del B', age: 22, gender: 'Female', interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
    const opened = memoryStore.openChatWithPeer(a.id, b.id);
    expect(opened).toBeTruthy();
    const msg = memoryStore.saveMessage(opened!.chatId, a.id, 'hello');
    expect(await deleteMessage(msg.id, b.id, 'everyone')).toBe(false);
    expect(await deleteMessage(msg.id, a.id, 'everyone')).toBe(true);
  });

  it('C7 stranger cannot delete for me', async () => {
    const a = memoryStore.register({
      fullName: 'Hide A', age: 22, gender: 'Male', interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
    const b = memoryStore.register({
      fullName: 'Hide B', age: 22, gender: 'Female', interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
    const stranger = memoryStore.register({
      fullName: 'Hide C', age: 22, gender: 'Male', interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
    const opened = memoryStore.openChatWithPeer(a.id, b.id);
    const msg = memoryStore.saveMessage(opened!.chatId, a.id, 'secret');
    expect(await deleteMessage(msg.id, stranger.id, 'me')).toBe(false);
    expect(await deleteMessage(msg.id, b.id, 'me')).toBe(true);
  });

  it('C8 only the recipient can open a view-once message', async () => {
    const a = memoryStore.register({
      fullName: 'VO A', age: 22, gender: 'Male', interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
    const b = memoryStore.register({
      fullName: 'VO B', age: 22, gender: 'Female', interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
    const stranger = memoryStore.register({
      fullName: 'VO C', age: 22, gender: 'Male', interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
    const opened = memoryStore.openChatWithPeer(a.id, b.id);
    const msg = memoryStore.saveMessage(opened!.chatId, a.id, 'peek', 'image', true);
    expect(await markViewOnceRead(msg.id, a.id)).toBe(false);
    expect(await markViewOnceRead(msg.id, stranger.id)).toBe(false);
    expect(await markViewOnceRead(msg.id, b.id)).toBe(true);
  });

  it('H11 register rejects under-18 and missing age', async () => {
    const young = await api(app, 'POST', '/api/auth/register', {
      body: { fullName: 'Kid', age: 16, gender: 'Male', interests: ['Music'], password: 'Pass1234' },
    });
    expect(young.status).toBe(400);
    const missing = await api(app, 'POST', '/api/auth/register', {
      body: { fullName: 'NoAge', gender: 'Male', interests: ['Music'], password: 'Pass1234' },
    });
    expect(missing.status).toBe(400);
  });

  it('register accepts displayName as an alias for fullName', async () => {
    const res = await api<{ token: string; user: { displayName: string } }>(app, 'POST', '/api/auth/register', {
      body: {
        displayName: 'Alias User',
        age: 25,
        gender: 'Male',
        interests: ['Music'],
        password: 'Pass1234',
      },
    });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.displayName).toBe('Alias User');
  });

  it('M5 login uses a generic credentials error', async () => {
    const { user } = await registerUser(app, 'Enum User');
    const unknown = await api<{ error: string }>(app, 'POST', '/api/auth/login', {
      body: { displayName: 'NobodyHere', password: 'Pass1234' },
    });
    const wrong = await api<{ error: string }>(app, 'POST', '/api/auth/login', {
      body: { displayName: user.displayName, password: 'Wrong999x' },
    });
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body.error).toBe('Invalid credentials');
    expect(wrong.body.error).toBe('Invalid credentials');
  });

  it('M2 JWT verify rejects non-HS256 algorithms', () => {
    const payload = { id: 'u1', userId: 'TN-00001-M', displayName: 'Alg' };
    const none = `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.`;
    expect(verifyToken(none)).toBeNull();
    const hs384 = jwt.sign(payload, env.jwtSecret, { algorithm: 'HS384' });
    expect(verifyToken(hs384)).toBeNull();
    const ok = jwt.sign(payload, env.jwtSecret, { algorithm: 'HS256' });
    expect(verifyToken(ok)?.id).toBe('u1');
  });
});
