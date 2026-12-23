/** Phase 10: what is stored about a chat cannot be read from the database or the media folder. */
import { readFile, writeFile } from 'fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pool } from '../server/db/pool.js';
import { getChatMessages } from '../server/services/adminService.js';
import { sealStoredMessages } from '../server/services/chatEncryption.js';
import { getMessagesForChat, submitReport } from '../server/services/chatService.js';
import { encryptStoredFiles, mediaPath, readAsDataUri, saveUpload } from '../server/services/mediaStorage.js';
import { open } from '../server/utils/secretBox.js';
import {
  baseUrl, connect, createChat, newUser, prepareServices, resetClients, saw, startStack, stopStack, waitFor,
} from './helpers/stack.js';

const servicesAvailable = await prepareServices();

const dump = async (chatId: string) => JSON.stringify(
  (await pool.query('SELECT body, reply_to FROM messages WHERE chat_id = $1 ORDER BY created_at', [chatId])).rows,
);
/** A JPEG as far as the server can tell, with recognisable bytes over several read blocks. */
const photo = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('salaam-'.repeat(30_000))]);

describe.skipIf(!servicesAvailable)('stored chats', () => {
  beforeAll(startStack, 60_000);
  beforeEach(resetClients);
  afterAll(stopStack);

  it('hides texts and quoted texts in the database, and shows them to both people and in reports', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const { roomId, chatId } = await createChat(a.id, b.id);
    const socket = await connect(a);
    socket.emit('send_message', { roomId, text: 'mera raaz', clientTempId: 't1' });
    await waitFor(() => saw(socket, 'message_ack').length === 1, 'first');
    socket.emit('send_message', {
      roomId, text: 'dekho', clientTempId: 't2',
      replyTo: { id: saw(socket, 'message_ack')[0].data.id, text: 'mera raaz', sender: 'user' },
    });
    await waitFor(() => saw(socket, 'message_ack').length === 2, 'second');
    expect(saw(socket, 'message_ack')[1].data).toMatchObject({ text: 'dekho', replyTo: { text: 'mera raaz' } });

    expect(await dump(chatId)).not.toMatch(/raaz|dekho/);
    for (const u of [a, b]) {
      const messages = await getMessagesForChat(chatId, u.id);
      expect(messages.map((m) => m.text)).toEqual(['mera raaz', 'dekho']);
      expect(messages[1].replyTo?.text).toBe('mera raaz');
    }
    expect((await getChatMessages(chatId))?.messages.map((m) => m.body)).toEqual(['mera raaz', 'dekho']);
    await submitReport(b.id, a.id, chatId, 'spam');
    const { evidence } = (await pool.query('SELECT evidence FROM reports WHERE reported_user_id = $1', [a.id])).rows[0];
    expect(JSON.parse(open(evidence, a.id)!).map((e: { body: string }) => e.body)).toEqual(['mera raaz', 'dekho']);
  });

  it('encrypts texts of older versions once, and leaves notes and photos working', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const { chatId } = await createChat(a.id, b.id);
    const add = (type: string, body: string, reply: unknown = null) => pool.query(
      'INSERT INTO messages (chat_id, sender_id, content_type, body, reply_to) VALUES ($1, $2, $3, $4, $5)',
      [chatId, a.id, type, body, reply && JSON.stringify(reply)],
    );
    await add('text', 'purana message');
    await add('image', '/media/abc.jpg', { id: 'x', text: 'purana jawab', senderId: b.id });
    expect(await sealStoredMessages()).toBe(2);
    expect(await sealStoredMessages()).toBe(0);
    const stored = await dump(chatId);
    expect(stored).not.toMatch(/purana/);
    expect(stored).toContain('/media/abc.jpg');
    const messages = await getMessagesForChat(chatId, a.id);
    expect(messages.map((m) => m.text)).toEqual(['purana message', '/media/abc.jpg']);
    expect(messages[1].replyTo?.text).toBe('purana jawab');
  });

  it('does not show a text that was moved to another chat', async () => {
    const [a, b, c, d] = [await newUser(), await newUser(), await newUser(), await newUser()];
    const first = await createChat(a.id, b.id);
    const socket = await connect(a);
    socket.emit('send_message', { roomId: first.roomId, text: 'sirf hamara' });
    await waitFor(() => saw(socket, 'message_ack').length === 1, 'answer');
    const second = await createChat(c.id, d.id);
    await pool.query('UPDATE messages SET chat_id = $2 WHERE chat_id = $1', [first.chatId, second.chatId]);
    expect((await getMessagesForChat(second.chatId, c.id))[0].text).toBe('This message cannot be read.');
  });

  it('encrypts files on disk and serves them whole and in parts, as a video player asks', async () => {
    const { id } = await newUser();
    const ref = await saveUpload(id, photo, 'image');
    const file = mediaPath(ref.replace('/media/', ''));
    expect((await readFile(file)).includes('salaam')).toBe(false);
    expect(await readAsDataUri(ref)).toBe(`data:image/jpeg;base64,${photo.toString('base64')}`);

    const get = async (range?: string, extra = {}) => {
      const res = await fetch(baseUrl() + ref, { headers: { ...(range && { Range: range }), ...extra } });
      return { res, data: Buffer.from(await res.arrayBuffer()) };
    };
    const whole = await get();
    expect(whole.res.headers.get('content-type')).toBe('image/jpeg');
    expect(whole.data.equals(photo)).toBe(true);
    for (const [range, from, to] of [
      ['bytes=0-1', 0, 2], ['bytes=5-37', 5, 38], ['bytes=70001-', 70001, photo.length],
      ['bytes=-9', photo.length - 9, photo.length], ['bytes=65535-140000', 65535, 140001],
    ] as const) {
      const part = await get(range);
      expect(part.res.status).toBe(206);
      expect(part.res.headers.get('content-range')).toBe(`bytes ${from}-${to - 1}/${photo.length}`);
      expect(part.data.equals(photo.subarray(from, to)), range).toBe(true);
    }
    expect((await get('bytes=9999999-')).res.status).toBe(416);
    expect((await get(undefined, {
      'If-None-Match': whole.res.headers.get('etag')!, 'Cache-Control': 'max-age=0',
    })).res.status).toBe(304);
    expect((await fetch(baseUrl() + ref, { method: 'HEAD' })).headers.get('content-length')).toBe(String(photo.length));
  });

  it('serves files of older versions before and after encrypting them', async () => {
    const { id } = await newUser();
    const ref = await saveUpload(id, photo, 'image');
    const file = mediaPath(ref.replace('/media/', ''));
    await writeFile(file, photo);
    const load = async () => Buffer.from(await (await fetch(baseUrl() + ref)).arrayBuffer());
    expect((await load()).equals(photo)).toBe(true);
    // Two servers starting together
    expect(await Promise.all([encryptStoredFiles(), encryptStoredFiles()])).toContain(1);
    expect((await load()).equals(photo)).toBe(true);
    expect(await encryptStoredFiles()).toBe(0);
    expect((await readFile(file)).includes('salaam')).toBe(false);
    expect((await load()).equals(photo)).toBe(true);
  });
});
