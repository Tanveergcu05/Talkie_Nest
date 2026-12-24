/** Phase 8: texts written without internet are sent once, in order, when the phone is back. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { pool } from '../server/db/pool.js';
import { openText } from '../server/utils/messageCipher.js';
import {
  connect, createChat, joinRoom, newUser, prepareServices, resetClients, saw, settle, startStack, stopStack, waitFor,
} from './helpers/stack.js';

const store = vi.hoisted(() => new Map<string, string>());
const emitted = vi.hoisted(() => [] as unknown[][]);
vi.mock('../mobile/node_modules/@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => { store.set(k, v); },
    removeItem: async (k: string) => { store.delete(k); },
    getAllKeys: async () => [...store.keys()],
    multiGet: async (keys: string[]) => keys.map((k) => [k, store.get(k) ?? null]),
    multiRemove: async (keys: string[]) => { keys.forEach((k) => store.delete(k)); },
  },
}));
vi.mock('../mobile/src/services/socketService', () => ({
  sendSocketMessage: (...args: unknown[]) => { emitted.push(args); return true; },
}));

import { getChatHistory, saveChatSession } from '../mobile/src/services/chatHistoryService';
import { recordRefused, recordSent, sendWaitingMessages } from '../mobile/src/services/outbox';

const servicesAvailable = await prepareServices();

describe.skipIf(!servicesAvailable)('sending again after a lost answer', () => {
  beforeAll(startStack, 60_000);
  beforeEach(resetClients);
  afterAll(stopStack);

  const bodies = async (chatId: string) => (
    await pool.query('SELECT body FROM messages WHERE chat_id = $1 ORDER BY created_at', [chatId])
  ).rows.map((r) => openText(r.body, chatId));

  it('stores the message once, tells the other person once, and confirms both times', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const { roomId, chatId } = await createChat(a.id, b.id);
    const [sa, sb] = [await connect(a), await connect(b)];
    await joinRoom(sb, roomId);
    await settle();
    // The room was never joined by the sender: their chat is closed.
    const message = { roomId, text: 'salam', clientTempId: 'local-1' };
    sa.emit('send_message', message);
    await waitFor(() => saw(sa, 'message_ack').length === 1, 'first answer');
    sa.close();
    const again = await connect(a);
    again.emit('send_message', message);
    await waitFor(() => saw(again, 'message_ack').length === 1, 'second answer');
    await settle();
    expect(saw(again, 'message_ack')[0].data).toMatchObject({
      id: saw(sa, 'message_ack')[0].data.id, clientTempId: 'local-1', roomId, status: 'sent',
    });
    expect(await bodies(chatId)).toEqual(['salam']);
    expect(saw(sb, 'new_message')).toHaveLength(1);

    await pool.query("UPDATE messages SET is_deleted = true, deleted_for = 'everyone' WHERE chat_id = $1", [chatId]);
    again.emit('send_message', message);
    await waitFor(() => saw(again, 'message_ack').length === 2, 'an answer for the deleted message');
    expect(saw(again, 'message_ack')[1].data.id).toBe(saw(sa, 'message_ack')[0].data.id);
  });

  it('stores it once when the old and the new connection deliver it together', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const { roomId, chatId } = await createChat(a.id, b.id);
    const sockets = [await connect(a), await connect(a)];
    sockets.forEach((s) => s.emit('send_message', { roomId, text: 'hello', clientTempId: 'local-2' }));
    await waitFor(() => sockets.every((s) => saw(s, 'message_ack').length === 1), 'both answers');
    expect(await bodies(chatId)).toEqual(['hello']);
    expect(sockets.flatMap((s) => saw(s, 'error_message'))).toEqual([]);
  });

  it('keeps the order of many messages that arrive at once', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const { roomId, chatId } = await createChat(a.id, b.id);
    const socket = await connect(a);
    const texts = Array.from({ length: 12 }, (_, i) => `line ${'abcdefghijkl'[i]}`);
    texts.forEach((text, i) => socket.emit('send_message', { roomId, text, clientTempId: `local-${i}` }));
    await waitFor(() => saw(socket, 'message_ack').length === texts.length, 'all answers');
    expect(await bodies(chatId)).toEqual(texts);
  });

  it('does not let somebody else use the repeat check to read a message', async () => {
    const [a, b, stranger] = [await newUser(), await newUser(), await newUser()];
    const { roomId } = await createChat(a.id, b.id);
    const socket = await connect(a);
    socket.emit('send_message', { roomId, text: 'private', clientTempId: 'local-3' });
    await waitFor(() => saw(socket, 'message_ack').length === 1, 'answer');
    const outside = await connect(stranger);
    outside.emit('send_message', { roomId, text: 'x', clientTempId: 'local-3' });
    await waitFor(() => saw(outside, 'error_message').length === 1, 'refusal');
    expect(saw(outside, 'message_ack')).toEqual([]);
  });
});

describe('messages waiting on the phone', () => {
  const draft = (id: string, minute: number, extra = {}) => ({
    id, clientTempId: id, text: id, sender: 'user' as const, status: 'pending' as const, timestamp: '10:00',
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(), ...extra,
  });
  const chat = (friendId: string, messages: ReturnType<typeof draft>[]) => ({
    id: `friend-${friendId}`, friendId, friendName: friendId, friendGender: 'Male', friendAge: 30, interests: [],
    messages, savedAt: '', lastMessageAt: '', roomId: `room-${friendId}`, isAiChat: false, isLocked: true,
  });
  beforeEach(() => { store.clear(); emitted.length = 0; });

  it('sends what waits in closed chats, and leaves the open chat to itself', async () => {
    await saveChatSession(chat('a', [
      draft('local-1', 1), draft('local-2', 2),
      draft('refused', 3, { status: 'failed' }), draft('photo', 4, { type: 'image' }),
    ]));
    await saveChatSession(chat('b', [draft('local-3', 5)]));
    await sendWaitingMessages('room-b');
    expect(emitted.map((e) => [e[0], e[1], e[4]])).toEqual([
      ['room-a', 'local-1', 'local-1'], ['room-a', 'local-2', 'local-2'],
    ]);
  });

  it('shows the message once as sent, also when the closing chat saves its old copy afterwards', async () => {
    const waiting = chat('a', [draft('local-1', 1)]);
    await saveChatSession(waiting);
    await recordSent({ ...draft('local-1', 2), id: 'server-id', status: 'sent', roomId: 'room-a' });
    await saveChatSession(waiting);
    const [saved] = await getChatHistory();
    expect(saved.messages.map((m) => [m.id, m.status])).toEqual([['server-id', 'sent']]);
    await sendWaitingMessages();
    expect(emitted).toEqual([]);
  });

  it('marks a refused message, does not send it again, and does not bring back a deleted chat', async () => {
    await saveChatSession(chat('a', [draft('local-1', 1)]));
    await recordRefused('local-1');
    await sendWaitingMessages();
    expect(emitted).toEqual([]);
    expect((await getChatHistory())[0].messages[0].status).toBe('failed');
    store.clear();
    await recordSent({ ...draft('local-1', 2), id: 'server-id', status: 'sent', roomId: 'room-a' });
    expect(await getChatHistory()).toEqual([]);
  });
});
