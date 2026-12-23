/** Phase 4: photos and videos are files, private, and gone when nothing uses them. */
import { existsSync } from 'fs';
import { readdir, rm } from 'fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { env } from '../server/config/env.js';
import { pool } from '../server/db/pool.js';
import * as chat from '../server/services/chatService.js';
import {
  deleteReleasedMedia, detectFileType, mediaPath, moveStoredMediaToFiles, saveUpload,
} from '../server/services/mediaStorage.js';
import { getReportEvidence, listReports } from '../server/services/adminService.js';
import { api } from './helpers/appFactory.js';
import {
  app, baseUrl, connect, createChat, joinRoom, newUser, prepareServices, resetClients, saw, startStack, stopStack,
  waitFor, type TestUser,
} from './helpers/stack.js';

const ready = await prepareServices();
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2Q==', 'base64');
const DATA_URI = `data:image/jpeg;base64,${JPEG.toString('base64')}`;
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypmp42'), Buffer.alloc(64, 1)]);

const upload = (user: TestUser | null, kind: string, body: Buffer) => fetch(`${baseUrl()}/api/media/${kind}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/octet-stream', ...(user ? { Authorization: `Bearer ${user.token}` } : {}) },
  body: new Uint8Array(body),
});
const uploaded = async (user: TestUser, kind = 'image', body = JPEG): Promise<string> => (
  (await (await upload(user, kind, body)).json()).mediaRef
);
const send = (user: TestUser, roomId: string, mediaRef: string, extra = {}) => (
  api<any>(app, 'POST', '/api/coins/send-media', { token: user.token, body: { roomId, mediaRef, ...extra } })
);
const status = async (ref: string) => (await fetch(baseUrl() + ref)).status;
const onDisk = (ref: string) => existsSync(mediaPath(ref.replace('/media/', '')));

describe.skipIf(!ready)('phase 4: media files', () => {
  beforeAll(startStack);
  beforeEach(resetClients);
  afterAll(async () => {
    await stopStack();
    await rm(env.mediaDir, { recursive: true, force: true });
  });

  async function chatOfTwo() {
    const [a, b] = [await newUser(500), await newUser(500)];
    return { a, b, ...await createChat(a.id, b.id) };
  }

  it('an uploaded photo reaches the other person as a small address, not as data', async () => {
    const { a, b, roomId } = await chatOfTwo();
    const socket = await connect(b);
    await joinRoom(socket, roomId);
    const res = await send(a, roomId, await uploaded(a));
    expect(res.status).toBe(200);
    expect(res.body.balance).toBe(450);
    await waitFor(() => saw(socket, 'new_message').length === 1, 'photo');
    const ref = saw(socket, 'new_message')[0].data.text;
    expect(ref).toMatch(/^\/media\/[a-f0-9]{48}\.jpg$/);
    const file = await fetch(baseUrl() + ref);
    expect(file.headers.get('content-type')).toBe('image/jpeg');
    expect(file.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Buffer.from(await file.arrayBuffer())).toEqual(JPEG);
  });

  it('a video can be read in parts, as phones do', async () => {
    const { a, roomId } = await chatOfTwo();
    const res = await send(a, roomId, await uploaded(a, 'video', MP4), { mediaType: 'video' });
    const part = await fetch(baseUrl() + res.body.message.text, { headers: { Range: 'bytes=4-11' } });
    expect(part.status).toBe(206);
    expect(await part.text()).toBe('ftypmp42');
  });

  it('refuses uploads without login, wrong types, and files that are too large', async () => {
    const u = await newUser();
    expect((await upload(null, 'image', JPEG)).status).toBe(401);
    expect((await upload(u, 'image', Buffer.from('<html><script>alert(1)</script>'))).status).toBe(400);
    expect((await upload(u, 'image', MP4)).status).toBe(400);
    expect((await upload(u, 'image', Buffer.alloc(0))).status).toBe(400);
    expect((await upload(u, 'image', Buffer.concat([JPEG, Buffer.alloc(5 * 1024 * 1024)]))).status).toBe(400);
    expect((await upload(u, 'video', Buffer.concat([MP4, Buffer.alloc(61 * 1024 * 1024)]))).status).toBeGreaterThanOrEqual(400);
    expect((await readdir(env.mediaDir)).filter((f) => f.endsWith('.part'))).toEqual([]);
    expect((await upload(u, 'other', JPEG)).status).toBe(404);
  });

  it('a file can be sent once and only by its owner, and a refusal costs nothing', async () => {
    const { a, b, roomId } = await chatOfTwo();
    const ref = await uploaded(a);
    expect((await send(b, roomId, ref)).status).toBe(400);
    expect((await send(a, roomId, ref)).status).toBe(200);
    expect((await send(a, roomId, ref)).status).toBe(400);
    expect((await send(a, roomId, '/media/../../package.json')).status).toBe(400);
    const { rows } = await pool.query('SELECT coins_balance FROM users WHERE id = ANY($1) ORDER BY coins_balance', [[a.id, b.id]]);
    expect(rows.map((r) => r.coins_balance)).toEqual([450, 500]);
  });

  it('made-up addresses show nothing', async () => {
    expect(await status(`/media/${'a'.repeat(48)}.jpg`)).toBe(404);
    expect(await status('/media/..%2F..%2Fpackage.json')).toBe(404);
  });

  it.each([
    ['the chat ends', (c: any) => chat.wipeChat(c.chatId, c.roomId)],
    ['the message is deleted for everyone', (c: any) => chat.deleteMessage(c.messageId, c.a.id, 'everyone')],
    ['the view-once photo was opened', (c: any) => chat.markViewOnceRead(c.messageId, c.b.id)],
    ['the sender deletes the account', (c: any) => pool.query('DELETE FROM chats WHERE id = $1', [c.chatId])
      .then(() => pool.query('DELETE FROM users WHERE id = $1', [c.a.id]))],
  ])('the file is gone when %s', async (_name, act) => {
    const c = await chatOfTwo();
    const res = await send(c.a, c.roomId, await uploaded(c.a), { viewOnce: true });
    const ref = res.body.message.text;
    expect(await status(ref)).toBe(200);
    await act({ ...c, messageId: res.body.message.id });
    expect(await status(ref)).toBe(404);
    await deleteReleasedMedia();
    expect(onDisk(ref)).toBe(false);
  });

  it('keeps used files and removes unused uploads after an hour', async () => {
    const { a, roomId } = await chatOfTwo();
    const used = (await send(a, roomId, await uploaded(a))).body.message.text;
    const unused = await uploaded(a);
    await deleteReleasedMedia();
    expect([onDisk(used), onDisk(unused)]).toEqual([true, true]);
    await pool.query(`UPDATE media_files SET delete_at = delete_at - INTERVAL '61 minutes'`);
    await deleteReleasedMedia();
    expect([onDisk(used), onDisk(unused)]).toEqual([true, false]);
  });

  it('a profile photo becomes a file, survives other edits, and is replaced cleanly', async () => {
    const u = await newUser();
    const patch = (body: unknown) => api<any>(app, 'PATCH', '/api/auth/me', { token: u.token, body });
    const first = (await patch({ avatarUri: DATA_URI })).body.user.avatarUri;
    expect(first).toMatch(/^\/media\//);
    const edited = await patch({ interests: ['Food'], avatarUri: first });
    expect(edited.body.user.avatarUri).toBe(first);
    const stranger = await newUser();
    const stolen = await api<any>(app, 'PATCH', '/api/auth/me', {
      token: stranger.token, body: { interests: ['Food'], avatarUri: first },
    });
    expect(stolen.body.user.avatarUri).toBeUndefined();
    const second = (await patch({ avatarUri: DATA_URI })).body.user.avatarUri;
    await deleteReleasedMedia();
    expect([onDisk(first), onDisk(second)]).toEqual([false, true]);
  });

  it('pictures from older versions move out of the database', async () => {
    const { a, b, chatId } = await chatOfTwo();
    await pool.query('UPDATE users SET avatar_uri = $2 WHERE id = $1', [a.id, DATA_URI]);
    await pool.query(
      `INSERT INTO messages (chat_id, sender_id, content_type, body) VALUES ($1, $2, 'image', $3), ($1, $2, 'text', $3)`,
      [chatId, a.id, DATA_URI],
    );
    expect(await moveStoredMediaToFiles()).toBe(2);
    const messages = await chat.getMessagesForChat(chatId, b.id);
    expect(messages.filter((m) => m.type === 'image').every((m) => m.text.startsWith('/media/'))).toBe(true);
    expect(messages.find((m) => m.type !== 'image')!.text).toBe(DATA_URI);
    await deleteReleasedMedia();
    expect(await status(messages.find((m) => m.type === 'image')!.text)).toBe(200);
  });

  it('a report still shows the photo after the chat is gone', async () => {
    const { a, b, roomId, chatId } = await chatOfTwo();
    await send(a, roomId, await uploaded(a));
    await chat.submitReport(b.id, a.id, chatId, 'inappropriate');
    await chat.wipeChat(chatId, roomId);
    await deleteReleasedMedia();
    const report = (await listReports()).find((r) => r.reportedUserId === a.id)!;
    expect((await getReportEvidence(report.id))![0].body).toBe(DATA_URI);
  });

  it('accepts the voice note containers phones record', async () => {
    const u = await newUser();
    const m4a = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypM4A '), Buffer.alloc(8)]);
    expect(await saveUpload(u.id, m4a, 'audio')).toMatch(/\.m4a$/);
    expect(detectFileType(MP4, 'audio')?.kind).toBe('audio');
    expect(detectFileType(Buffer.from('GIF89a'))).toBeNull();
  });
});
