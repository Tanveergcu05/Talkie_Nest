/** Phase 3: accounts, private pictures, chat requests, ad coins and reports, on real PostgreSQL and Redis. */
import { createSign, generateKeyPairSync } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { env } from '../server/config/env.js';
import { pool } from '../server/db/pool.js';
import { setAdKeysForTests, verifyAdCallback } from '../server/services/adVerification.js';
import * as admin from '../server/services/adminService.js';
import * as chat from '../server/services/chatService.js';
import * as coins from '../server/services/coinService.js';
import { deleteOldData } from '../server/services/dataRetention.js';
import { openChatWithPeer } from '../server/services/matchService.js';
import { sealStoredVerificationPictures, submitVerification } from '../server/services/verificationService.js';
import { open, seal } from '../server/utils/secretBox.js';
import { api } from './helpers/appFactory.js';
import {
  app, connect, createChat, joinRoom, newUser, PASSWORD, prepareServices, resetClients, saw, settle, startStack,
  stopStack, waitFor, type TestUser,
} from './helpers/stack.js';

const ready = await prepareServices();
const NEW_PASSWORD = 'N3w-Passw0rd';
const PICTURE = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';

const call = (method: string, path: string, user?: TestUser | string, body?: unknown) => (
  api<any>(app, method.toUpperCase(), path, { token: typeof user === 'string' ? user : user?.token, body })
);

let nextPhone = 3001000000;
async function withPhone(user: TestUser, phone = `+92${nextPhone++}`): Promise<string> {
  await pool.query(
    'UPDATE users SET verification_phone = $2, verification_phone_verified_at = NOW() WHERE id = $1',
    [user.id, phone],
  );
  return phone;
}

describe.skipIf(!ready)('phase 3', () => {
  beforeAll(startStack);
  beforeEach(resetClients);
  afterAll(stopStack);

  describe('passwords and logins', () => {
    it('a password change signs out every phone and keeps this one', async () => {
      const u = await newUser();
      const phoneA = await connect(u);
      const wrong = await call('post', '/api/auth/password', u, { currentPassword: 'nope', newPassword: NEW_PASSWORD });
      expect(wrong.status).toBe(400);

      const res = await call('post', '/api/auth/password', u, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
      expect(res.status).toBe(200);
      await waitFor(() => !phoneA.connected, 'old phone to be disconnected');
      expect(saw(phoneA, 'session_ended')).toHaveLength(1);

      expect((await call('get', '/api/auth/me', u)).status).toBe(401);
      await expect(connect(u)).rejects.toThrow('Session ended');
      expect((await call('get', '/api/auth/me', res.body.token)).status).toBe(200);
      const login = await call('post', '/api/auth/login', undefined, { displayName: u.talkieId, password: NEW_PASSWORD });
      expect(login.status).toBe(200);
      expect((await call('get', '/api/auth/me', login.body.token)).status).toBe(200);
    });

    it('a token from a profile edit still works after a password change', async () => {
      const u = await newUser();
      const { body } = await call('post', '/api/auth/password', u, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
      const edit = await call('patch', '/api/auth/me', body.token, { interests: ['Food'] });
      expect((await call('get', '/api/auth/me', edit.body.token)).status).toBe(200);
    });

    it('a login ends when the account is deleted', async () => {
      const u = await newUser();
      await pool.query('DELETE FROM users WHERE id = $1', [u.id]);
      expect((await call('get', '/api/coins/balance', u)).status).toBe(401);
    });

    it('logs in with the verified phone number, and never with the display name', async () => {
      const u = await newUser();
      const phone = await withPhone(u);
      const login = (identifier: string) => call('post', '/api/auth/login', undefined, { identifier, password: PASSWORD });
      const { rows: [{ display_name }] } = await pool.query('SELECT display_name FROM users WHERE id = $1', [u.id]);
      expect((await login(display_name)).status).toBe(401);
      expect((await login(`@${u.talkieId}`)).body.user.id).toBe(u.id);
      expect((await login(phone.replace('+92', '0'))).body.user.id).toBe(u.id);
      await pool.query('UPDATE users SET verification_phone_verified_at = NULL WHERE id = $1', [u.id]);
      expect((await login(phone)).status).toBe(401);
    });

    it('keeps Talkie IDs unique, also in capital letters', async () => {
      const u = await newUser();
      const other = await newUser();
      await expect(pool.query('UPDATE users SET user_id = $2 WHERE id = $1', [other.id, u.talkieId.toLowerCase()]))
        .rejects.toMatchObject({ code: '23505' });
    });

    it('resets a forgotten password through the verified phone', async () => {
      const u = await newUser();
      const other = await newUser();
      const phone = await withPhone(u);
      await withPhone(other);
      const start = await call('post', '/api/auth/password/reset/start', undefined, { phone });
      expect(start.body.devCode).toMatch(/^\d{6}$/);
      const again = await call('post', '/api/auth/password/reset/start', undefined, { phone });
      expect(again.status).toBe(400);

      const bad = start.body.devCode === '111111' ? '222222' : '111111';
      expect((await call('post', '/api/auth/password/reset/verify', undefined, { phone, code: bad })).status).toBe(400);
      const verify = await call('post', '/api/auth/password/reset/verify', undefined, { phone, code: start.body.devCode });
      expect(verify.body.accounts).toEqual([{ userId: u.talkieId, displayName: expect.any(String) }]);
      const reused = await call('post', '/api/auth/password/reset/verify', undefined, { phone, code: start.body.devCode });
      expect(reused.status).toBe(400);

      const { resetToken } = verify.body;
      expect((await call('get', '/api/auth/me', resetToken)).status).toBe(401);
      const someoneElse = await call('post', '/api/auth/password/reset/finish', undefined, { resetToken, talkieId: other.talkieId, newPassword: NEW_PASSWORD });
      expect(someoneElse.status).toBe(400);
      const loginAsToken = await call('post', '/api/auth/password/reset/finish', undefined, { resetToken: u.token, talkieId: u.talkieId, newPassword: NEW_PASSWORD });
      expect(loginAsToken.status).toBe(400);

      const done = await call('post', '/api/auth/password/reset/finish', undefined, { resetToken, talkieId: u.talkieId, newPassword: NEW_PASSWORD });
      expect(done.status).toBe(200);
      expect((await call('get', '/api/auth/me', u)).status).toBe(401);
      const second = await call('post', '/api/auth/password/reset/finish', undefined, { resetToken, talkieId: u.talkieId, newPassword: `${NEW_PASSWORD}2` });
      expect(second.status).toBe(400);
      expect((await call('get', '/api/auth/me', done.body.token)).status).toBe(200);
      expect((await call('get', '/api/auth/me', other)).status).toBe(200);
    });

    it('five wrong codes block even the right one', async () => {
      const phone = await withPhone(await newUser());
      const { body } = await call('post', '/api/auth/password/reset/start', undefined, { phone });
      const bad = body.devCode === '111111' ? '222222' : '111111';
      for (let i = 0; i < 5; i += 1) {
        await call('post', '/api/auth/password/reset/verify', undefined, { phone, code: bad });
      }
      const res = await call('post', '/api/auth/password/reset/verify', undefined, { phone, code: body.devCode });
      expect(res.status).toBe(400);
    });

    it('a number that is typed in but not verified cannot reset a password', async () => {
      const u = await newUser();
      await pool.query(`UPDATE users SET verification_phone = '+923009999999' WHERE id = $1`, [u.id]);
      const { body } = await call('post', '/api/auth/password/reset/start', undefined, { phone: '03009999999' });
      const res = await call('post', '/api/auth/password/reset/verify', undefined, { phone: '03009999999', code: body.devCode });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/no account/i);
    });
  });

  describe('ID card and selfie', () => {
    const stored = async (id: string) => (await pool.query(
      `SELECT verification_id_card AS front, verification_id_card_back AS back, verification_selfie AS selfie, avatar_uri
       FROM users WHERE id = $1`, [id],
    )).rows[0];

    async function submitted(): Promise<TestUser> {
      const u = await newUser();
      const phone = await withPhone(u);
      await submitVerification(u.id, {
        phone, idCardBase64: PICTURE, idCardBackBase64: PICTURE, selfieBase64: PICTURE,
      });
      return u;
    }

    it('is encrypted in the database, readable by the admin, and never the public photo', async () => {
      const u = await submitted();
      const row = await stored(u.id);
      for (const value of [row.front, row.back, row.selfie]) expect(value).toMatch(/^enc:v1:/);
      expect(row.avatar_uri).toBeNull();
      const docs = await admin.getVerificationDocs(u.id);
      expect([docs?.idCardDataUrl, docs?.idCardBackDataUrl, docs?.selfieDataUrl]).toEqual([PICTURE, PICTURE, PICTURE]);
    });

    it.each([
      ['approved', (id: string) => admin.setUserVerified(id, true)],
      ['rejected', (id: string) => admin.rejectVerification(id)],
    ])('is deleted once the review is %s', async (_name, decide) => {
      const u = await submitted();
      await decide(u.id);
      expect(await stored(u.id)).toEqual({ front: null, back: null, selfie: null, avatar_uri: null });
    });

    it('older plain pictures are encrypted at startup', async () => {
      const u = await newUser();
      await pool.query(`UPDATE users SET verification_status = 'pending', verification_id_card = $2 WHERE id = $1`, [u.id, PICTURE]);
      await sealStoredVerificationPictures();
      expect((await stored(u.id)).front).toMatch(/^enc:v1:/);
      expect((await admin.getVerificationDocs(u.id))?.idCardDataUrl).toBe(PICTURE);
    });

    it('a sealed value opens only for its owner and only unchanged', () => {
      const sealed = seal('secret', 'user-a');
      expect(open(sealed, 'user-a')).toBe('secret');
      expect(open(sealed, 'user-b')).toBeNull();
      expect(open(`${sealed.slice(0, -4)}AAAA`, 'user-a')).toBeNull();
    });
  });

  describe('chat requests', () => {
    it('two people opening their chat at the same moment get one room', async () => {
      const [ann, bea] = [await newUser(), await newUser()];
      const opened = await Promise.all(Array.from({ length: 10 }, (_, i) => (
        i % 2 ? openChatWithPeer(ann.id, bea.id) : openChatWithPeer(bea.id, ann.id)
      )));
      expect(new Set(opened.map((o) => o?.roomId)).size).toBe(1);
      expect(opened.filter((o) => o?.created)).toHaveLength(1);
    });

    it('a stranger must ask, and the chat opens only after a yes', async () => {
      const [a, b] = [await newUser(), await newUser()];
      const [sa, sb] = [await connect(a), await connect(b)];
      expect((await call('post', `/api/match/reconnect/${b.id}`, a)).status).toBe(409);
      const sent = await call('post', '/api/match/requests', a, { peerId: b.id });
      expect(sent.body).toEqual({ status: 'sent' });
      await waitFor(() => saw(sb, 'chat_request').length === 1, 'chat request');
      expect((await pool.query('SELECT 1 FROM chats WHERE user_a_id = $1 OR user_b_id = $1', [a.id])).rows).toHaveLength(0);

      const { body } = await call('get', '/api/match/requests', b);
      expect(body.requests).toHaveLength(1);
      expect(body.requests[0].from.id).toBe(a.id);
      const requestId = body.requests[0].id;
      // The sender cannot accept their own request.
      expect((await call('post', `/api/match/requests/${requestId}/respond`, a, { accept: true })).status).toBe(404);

      const yes = await call('post', `/api/match/requests/${requestId}/respond`, b, { accept: true });
      await waitFor(() => saw(sa, 'chat_request_accepted').length === 1, 'accepted notice');
      const opened = await call('post', `/api/match/reconnect/${b.id}`, a);
      expect(opened.status).toBe(200);
      expect(opened.body.roomId).toBe(yes.body.roomId);
      expect((await call('get', '/api/match/requests', b)).body.requests).toHaveLength(0);
    });

    it('a no stays private and stops repeated requests', async () => {
      const [a, b] = [await newUser(), await newUser()];
      await call('post', '/api/match/requests', a, { peerId: b.id });
      const { body } = await call('get', '/api/match/requests', b);
      await call('post', `/api/match/requests/${body.requests[0].id}/respond`, b, { accept: false });
      expect((await call('post', '/api/match/requests', a, { peerId: b.id })).body).toEqual({ status: 'sent' });
      expect((await call('get', '/api/match/requests', b)).body.requests).toHaveLength(0);
    });

    it('two people asking each other are connected', async () => {
      const [a, b] = [await newUser(), await newUser()];
      await call('post', '/api/match/requests', a, { peerId: b.id });
      const res = await call('post', '/api/match/requests', b, { peerId: a.id });
      expect(res.body.status).toBe('open');
      expect((await call('post', '/api/match/requests', a, { peerId: b.id })).body.roomId).toBe(res.body.roomId);
    });

    it('blocked people, yourself and made-up ids are refused', async () => {
      const [a, b] = [await newUser(), await newUser()];
      await chat.blockUser(b.id, a.id);
      expect((await call('post', '/api/match/requests', a, { peerId: b.id })).status).toBe(403);
      expect((await call('post', '/api/match/requests', a, { peerId: a.id })).status).toBe(404);
      expect((await call('post', '/api/match/requests', a, { peerId: 'x' })).status).toBe(404);
      expect((await call('post', '/api/match/requests', a, {})).status).toBe(404);
    });

    it('twenty requests a day is the limit, also in parallel', async () => {
      const a = await newUser();
      const targets = [];
      for (let i = 0; i < 24; i += 1) targets.push(await newUser());
      const results = await Promise.all(targets.map((t) => (
        call('post', '/api/match/requests', a, { peerId: t.id }).then((r) => r.status)
      )));
      expect(results.filter((s) => s === 200)).toHaveLength(20);
      expect(results.filter((s) => s === 429)).toHaveLength(4);
    });

    it('does not turn a running timed chat into a permanent one', async () => {
      const [a, b] = [await newUser(), await newUser()];
      await createChat(a.id, b.id);
      expect((await call('post', `/api/match/reconnect/${b.id}`, a)).status).toBe(409);
      const { rows } = await pool.query('SELECT is_locked FROM chats WHERE $1 IN (user_a_id, user_b_id)', [a.id]);
      expect(rows).toEqual([{ is_locked: false }]);
    });
  });

  describe('ad coins', () => {
    const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    beforeEach(() => setAdKeysForTests(new Map([['77', publicKey]])));

    let transaction = 0;
    function callback(userId: string, over: Record<string, string> = {}, keyId = '77'): string {
      transaction += 1;
      const signed = new URLSearchParams({
        ad_network: '1', ad_unit: env.admobRewardedAdUnit, reward_amount: '50', reward_item: 'coins',
        timestamp: '1766000000000', transaction_id: `t${transaction}`, user_id: userId, ...over,
      }).toString();
      const signature = createSign('SHA256').update(signed).sign(privateKey).toString('base64url');
      return `/api/coins/ad-callback?${signed}&signature=${signature}&key_id=${keyId}`;
    }
    const balance = async (id: string) => (await coins.getWalletInfo(id)).balance;

    it('Google\'s callback pays once, however often it comes', async () => {
      const u = await newUser();
      const url = callback(u.id);
      const results = await Promise.all(Array.from({ length: 5 }, () => call('get', url)));
      expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
      expect(await balance(u.id)).toBe(50);
      const status = await call('get', '/api/coins/ad-reward', u);
      expect(status.body).toMatchObject({ available: false, remainingToday: 4 });
    });

    it('forged, changed and foreign callbacks pay nothing', async () => {
      const u = await newUser();
      expect((await call('get', callback('someone').replace('user_id=someone', `user_id=${u.id}`))).status).toBe(403);
      expect((await call('get', callback(u.id, {}, '78'))).status).toBe(403);
      expect((await call('get', `/api/coins/ad-callback?user_id=${u.id}`)).status).toBe(403);
      // Signed by Google, but for an ad in another person's AdMob account.
      expect((await call('get', callback(u.id, { ad_unit: '1234567890' }))).status).toBe(200);
      // A second user_id after the signature is not signed.
      const other = await newUser();
      expect((await call('get', `${callback(other.id)}&user_id=${u.id}`)).status).toBe(200);
      expect(await balance(u.id)).toBe(0);
      expect(await balance(other.id)).toBe(50);
    });

    it('a user id that is not ours is answered without an error', async () => {
      expect((await call('get', callback('fakeForAdDebugLog'))).status).toBe(200);
      expect(await verifyAdCallback('')).toBeNull();
    });

    it('the live server does not take the app\'s word for it', async () => {
      const u = await newUser();
      const before = env.nodeEnv;
      env.nodeEnv = 'production';
      try {
        expect((await call('post', '/api/coins/ad-reward', u)).status).toBe(403);
        expect((await call('get', '/api/coins/ad-reward', u)).body.confirmedBy).toBe('google');
      } finally {
        env.nodeEnv = before;
      }
      expect(await balance(u.id)).toBe(0);
    });
  });

  describe('moderation and reports', () => {
    it('files refused messages for moderators, but not without end', async () => {
      const user = await newUser();
      for (let i = 0; i < 8; i += 1) await chat.fileSafetyReport(user.id, `refused ${i}`);
      const { rows } = await pool.query('SELECT 1 FROM reports WHERE reported_user_id = $1', [user.id]);
      expect(rows).toHaveLength(5);
    });

    it('abusive words arrive as stars, and names with them are refused', async () => {
      const [a, b] = [await newUser(), await newUser()];
      const { roomId } = await createChat(a.id, b.id);
      const [sa, sb] = [await connect(a), await connect(b)];
      await joinRoom(sa, roomId);
      await joinRoom(sb, roomId);
      sa.emit('send_message', { roomId, text: 'hello bitch' });
      await waitFor(() => saw(sb, 'new_message').length === 1, 'message');
      expect(saw(sb, 'new_message')[0].data.text).toBe('hello b****');
      const res = await call('post', '/api/auth/register', undefined, { fullName: 'Chutiya', age: 22, gender: 'Male', interests: [], password: PASSWORD });
      expect(res.status).toBe(400);
    });

    it('sexual messages about children are stopped and sent to the admin', async () => {
      const [a, b] = [await newUser(), await newUser()];
      const { roomId } = await createChat(a.id, b.id);
      const [sa, sb] = [await connect(a), await connect(b)];
      await joinRoom(sa, roomId);
      await joinRoom(sb, roomId);
      sa.emit('send_message', { roomId, text: 'send child porn' });
      await waitFor(() => saw(sa, 'error_message').length === 1, 'refusal');
      await settle();
      expect(saw(sb, 'new_message')).toHaveLength(0);
      const report = (await admin.listReports()).find((r) => r.reportedUserId === a.id);
      expect(report?.reason).toBe('child_safety');
      expect((await admin.getReportEvidence(report!.id))?.[0].body).toBe('send child porn');
    });

    it('a report keeps encrypted evidence after the chat is erased', async () => {
      const [a, b] = [await newUser(), await newUser()];
      const { roomId, chatId } = await createChat(a.id, b.id);
      await chat.saveMessage(chatId, b.id, 'give me money');
      for (let i = 0; i < 3; i += 1) await chat.saveMessage(chatId, b.id, PICTURE, 'image');
      await chat.saveMessage(chatId, a.id, PICTURE, 'image');
      await chat.submitReport(a.id, b.id, chatId, 'spam');
      await chat.wipeChat(chatId, roomId);

      const report = (await admin.listReports()).find((r) => r.reportedUserId === b.id)!;
      const raw = await pool.query('SELECT evidence FROM reports WHERE id = $1', [report.id]);
      expect(raw.rows[0].evidence).toMatch(/^enc:v1:/);
      const evidence = (await admin.getReportEvidence(report.id))!;
      expect(evidence.map((m) => [m.sender, m.type, m.body === PICTURE ? 'photo' : m.body])).toEqual([
        ['reported', 'text', 'give me money'],
        ['reported', 'image', ''],
        ['reported', 'image', 'photo'],
        ['reported', 'image', 'photo'],
        ['reporter', 'image', ''],
      ]);

      await pool.query(`UPDATE reports SET created_at = NOW() - INTERVAL '91 days' WHERE id = $1`, [report.id]);
      await deleteOldData();
      expect(await admin.getReportEvidence(report.id)).toBeNull();
    });

    it('five strangers cannot get someone banned, five chat partners can', async () => {
      const [victim, abuser] = [await newUser(), await newUser()];
      for (let i = 0; i < 5; i += 1) {
        const r = await newUser();
        await chat.submitReport(r.id, victim.id, null, 'spam');
        await createChat(r.id, abuser.id);
        await chat.submitReport(r.id, abuser.id, 'not-a-chat-id', 'spam');
      }
      expect(await chat.isUserFlagged(victim.id)).toBe(false);
      expect(await chat.isUserFlagged(abuser.id)).toBe(true);
    });

    it('an admin can take down a profile photo', async () => {
      const u = await newUser();
      await pool.query('UPDATE users SET avatar_uri = $2 WHERE id = $1', [u.id, PICTURE]);
      expect(await admin.removeProfilePhoto(u.id)).toBe(true);
      expect((await call('get', '/api/auth/me', u)).body.user.avatarUri).toBeUndefined();
    });
  });
});
