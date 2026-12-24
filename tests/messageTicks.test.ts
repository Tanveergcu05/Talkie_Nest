/** One tick: sent. Two ticks: on the other phone. Blue ticks: read. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CONTINUE_QUESTION, stripSafeZoneNotices } from '../mobile/src/utils/chatConstants';
import { laterStatus } from '../mobile/src/utils/messageStatus';
import { pool } from '../server/db/pool.js';
import { getMessagesForChat } from '../server/services/chatService.js';
import {
  connect, createChat, joinRoom, newUser, prepareServices, resetClients, saw, settle, startStack, stopStack, waitFor,
} from './helpers/stack.js';

const servicesAvailable = await prepareServices();

describe('tick order', () => {
  it('only goes forward', () => {
    expect(laterStatus('sent', 'delivered')).toBe('delivered');
    expect(laterStatus('seen', 'delivered')).toBe('seen');
    expect(laterStatus('delivered', 'sent')).toBe('delivered');
    expect(laterStatus('pending', 'sent')).toBe('sent');
    expect(laterStatus('sent', undefined)).toBe('sent');
  });
});

describe('a kept chat', () => {
  it('no longer asks to continue', () => {
    const line = (sender: 'system' | 'matched', text: string) => ({ id: text, sender, text }) as never;
    const kept = stripSafeZoneNotices([line('matched', 'salam'), line('system', CONTINUE_QUESTION)]);
    expect(kept.map((m) => m.text)).toEqual(['salam']);
    // Someone may really write this sentence.
    expect(stripSafeZoneNotices([line('matched', CONTINUE_QUESTION)])).toHaveLength(1);
  });
});

describe.skipIf(!servicesAvailable)('message ticks', () => {
  beforeAll(startStack, 60_000);
  beforeEach(resetClients);
  afterAll(stopStack);

  const send = async (roomId: string, sender: Awaited<ReturnType<typeof connect>>) => {
    sender.emit('send_message', { roomId, text: 'salam' });
    await waitFor(() => saw(sender, 'message_ack').length > 0, 'the answer');
    return saw(sender, 'message_ack')[0].data.id as string;
  };

  it('is delivered when the other phone gets it, and read when the chat is open there', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const { roomId, chatId } = await createChat(a.id, b.id);
    const [sa, sb] = [await connect(a), await connect(b)];
    await joinRoom(sa, roomId);
    await settle();
    const id = await send(roomId, sa);
    const status = async () => (await getMessagesForChat(chatId, a.id)).find((m) => m.id === id)?.status;
    expect(await status()).toBe('sent');

    await waitFor(() => saw(sb, 'inbox_message').length > 0, 'the message');
    sb.emit('messages_delivered', { roomId, messageIds: [id] });
    await waitFor(() => saw(sa, 'messages_delivered').length > 0, 'two ticks');
    expect(saw(sa, 'messages_delivered')[0].data).toEqual({ roomId, messageIds: [id] });
    expect(await status()).toBe('delivered');

    sb.emit('messages_seen', { roomId, messageIds: [id] });
    await waitFor(() => saw(sa, 'messages_seen').length > 0, 'blue ticks');
    expect(await status()).toBe('seen');
  });

  it('is delivered when a phone that was offline comes back', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const { roomId } = await createChat(a.id, b.id);
    const sa = await connect(a);
    await joinRoom(sa, roomId);
    const id = await send(roomId, sa);
    expect(saw(sa, 'messages_delivered')).toEqual([]);
    await connect(b);
    await waitFor(() => saw(sa, 'messages_delivered').length > 0, 'two ticks');
    expect(saw(sa, 'messages_delivered')[0].data).toEqual({ roomId, messageIds: [id] });
  });

  it('ignores a stranger, and the sender', async () => {
    const [a, b, stranger] = [await newUser(), await newUser(), await newUser()];
    const { roomId, chatId } = await createChat(a.id, b.id);
    const [sa, sx] = [await connect(a), await connect(stranger)];
    await joinRoom(sa, roomId);
    const id = await send(roomId, sa);
    sx.emit('messages_delivered', { roomId, messageIds: [id] });
    sa.emit('messages_delivered', { roomId, messageIds: [id] });
    await settle();
    expect((await getMessagesForChat(chatId, a.id))[0].status).toBe('sent');
  });

  it('shows a friend as online at once when their app opens, only in a kept chat', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const { roomId } = await createChat(a.id, b.id);
    const sa = await connect(a);
    await joinRoom(sa, roomId);
    await settle();
    const online = () => saw(sa, 'peer_status').filter((e) => e.data.userId === b.id && e.data.online);

    const first = await connect(b);
    await settle();
    expect(online()).toEqual([]);
    first.disconnect();

    await pool.query('UPDATE chats SET is_locked = TRUE WHERE room_id = $1', [roomId]);
    await connect(b);
    await waitFor(() => online().length > 0, 'online');
  });
});
