import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { env } from '../server/config/env.js';
import { pool } from '../server/db/pool.js';
import * as admin from '../server/services/adminService.js';
import * as chat from '../server/services/chatService.js';
import { loginUser } from '../server/services/authService.js';
import { setUserOnline } from '../server/services/matchService.js';
import { requestApp } from './helpers/http.js';
import {
  app, createChat, newUser, PASSWORD, prepareServices, resetClients, startStack, stopStack, verifyPhone,
} from './helpers/stack.js';

const ready = await prepareServices();

const call = (method: string, path: string, body?: unknown) => requestApp<any>(app, method, `/api/admin${path}`, {
  headers: { 'X-Admin-Key': env.adminKey }, body,
});
const lastAudit = async () => {
  // Entries are written in the background.
  await new Promise((r) => setTimeout(r, 50));
  return (await admin.getAuditLog(1))[0];
};

describe.skipIf(!ready)('admin panel', () => {
  beforeAll(startStack);
  afterAll(stopStack);
  beforeEach(async () => {
    await resetClients();
    await pool.query('DELETE FROM reports');
    await pool.query('DELETE FROM users');
  });

  describe('users', () => {
    it('search finds everyone, not only the newest page, and % is an ordinary character', async () => {
      const first = await newUser();
      await verifyPhone(first.id, '+923001234567');
      for (let i = 0; i < 3; i += 1) await newUser();
      const page = await call('GET', '/users?limit=2');
      expect([page.body.users.length, page.body.total]).toEqual([2, 4]);
      for (const text of [`@${first.talkieId}`, first.talkieId.toLowerCase(), '3001234567']) {
        const found = await call('GET', `/users?limit=2&search=${encodeURIComponent(text)}`);
        expect(found.body.users.map((u: any) => u.id)).toEqual([first.id]);
      }
      expect((await call('GET', '/users?search=%25')).body.total).toBe(0);
    });

    it('filters by online and by open reports', async () => {
      const [a, b] = [await newUser(), await newUser()];
      await setUserOnline(a.id);
      await chat.submitReport(a.id, b.id, null, 'spam');
      const ids = async (qs: string) => (await call('GET', `/users?${qs}`)).body.users.map((u: any) => u.id);
      expect(await ids('online=true')).toEqual([a.id]);
      expect(await ids('online=false')).toEqual([b.id]);
      expect(await ids('reported=true')).toEqual([b.id]);
    });

    it('sorts by balance and survives a nonsense page size', async () => {
      const [poor, rich] = [await newUser(5), await newUser(900)];
      const res = await call('GET', '/users?sort=balance&limit=-3&offset=abc');
      expect(res.body.users.map((u: any) => u.id)).toEqual([rich.id, poor.id]);
    });
  });

  describe('bans', () => {
    it('a timed ban that is over lets the person log in again', async () => {
      const u = await newUser();
      expect((await call('POST', `/ban/${u.id}`, { hours: 72, reason: 'spam' })).status).toBe(200);
      await expect(loginUser(u.talkieId, PASSWORD)).rejects.toThrow(/restricted until \d+ \w+ \d{4}/);
      expect(await lastAudit()).toMatchObject({ action: 'ban', targetLabel: u.talkieId, details: '3 days: spam' });

      await pool.query(`UPDATE users SET flagged_until = NOW() - INTERVAL '1 minute' WHERE id = $1`, [u.id]);
      expect((await admin.getUser(u.id))?.isFlagged).toBe(false);
      expect((await admin.getStats()).flaggedUsers).toBe(0);
      expect((await loginUser(u.talkieId, PASSWORD)).token).toBeTruthy();
    });

    it('a permanent ban says so, and refuses a wrong length', async () => {
      const u = await newUser();
      for (const hours of [0, -5, 1.5, '24', 1e9]) {
        expect((await call('POST', `/ban/${u.id}`, { hours })).status).toBe(400);
      }
      expect((await admin.getUser(u.id))?.isFlagged).toBe(false);
      await call('POST', `/ban/${u.id}`);
      await expect(loginUser(u.talkieId, PASSWORD)).rejects.toThrow('restricted by an administrator');
    });
  });

  describe('reports', () => {
    it('stay on record after review, and can be opened again', async () => {
      const [a, b] = [await newUser(), await newUser()];
      await chat.submitReport(a.id, b.id, null, 'spam');
      const [report] = await admin.listReports({ open: true });
      expect(report).toMatchObject({ reportedUserId: b.id, resolution: null, reportedBanned: false });

      expect((await call('DELETE', `/reports/${report.id}`)).status).toBe(200);
      expect(await lastAudit()).toMatchObject({ action: 'dismiss_report', targetLabel: b.talkieId });
      expect(await admin.listReports({ open: true })).toEqual([]);
      expect((await admin.listReports({ open: false }))[0].resolution).toBe('dismissed');
      expect(await admin.getStats()).toMatchObject({ openReports: 0, totalReports: 1 });

      await call('POST', `/reports/${report.id}/reopen`);
      expect((await admin.getStats()).openReports).toBe(1);
    });

    it('a ban handles every open report about that person', async () => {
      const [a, b, c] = [await newUser(), await newUser(), await newUser()];
      await chat.submitReport(a.id, b.id, null, 'spam');
      await chat.submitReport(c.id, b.id, null, 'fake');
      await chat.submitReport(a.id, c.id, null, 'spam');
      await call('POST', `/ban/${b.id}`, { hours: 24 });
      expect((await admin.listReports({ userId: b.id })).map((r) => [r.resolution, r.reportedBanned]))
        .toEqual([['banned', true], ['banned', true]]);
      expect((await admin.listReports({ open: true })).map((r) => r.reportedUserId)).toEqual([c.id]);
    });

    it('dismissed reports do not count towards the automatic ban', async () => {
      const target = await newUser();
      const report = async () => {
        const r = await newUser();
        await createChat(r.id, target.id);
        await chat.submitReport(r.id, target.id, null, 'spam');
      };
      for (let i = 0; i < 4; i += 1) await report();
      for (const r of await admin.listReports({ open: true })) await admin.dismissReport(r.id);
      await report();
      expect(await chat.isUserFlagged(target.id)).toBe(false);
    });

    it('reports about children come first, and a deleted account does not break the list', async () => {
      const [a, b, c] = [await newUser(), await newUser(), await newUser()];
      await chat.submitReport(a.id, b.id, null, 'underage');
      await chat.submitReport(a.id, c.id, null, 'spam');
      await pool.query('DELETE FROM users WHERE id = $1', [c.id]);
      const { reports } = (await call('GET', '/reports')).body;
      expect(reports.map((r: any) => [r.reason, r.reportedUserId])).toEqual([['underage', b.id], ['spam', null]]);
      expect((await admin.getStats()).openChildSafetyReports).toBe(1);
    });
  });

  it('reading a private chat is recorded, and view-once photos stay hidden', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const { chatId } = await createChat(a.id, b.id);
    await chat.saveMessage(chatId, a.id, 'hello');
    await pool.query(
      `INSERT INTO messages (chat_id, sender_id, content_type, body, is_view_once) VALUES ($1, $2, 'image', '/media/secret', true)`,
      [chatId, a.id],
    );
    const { messages } = (await call('GET', `/chats/${chatId}/messages`)).body;
    expect(messages.map((m: any) => m.body)).toEqual(['hello', '[view once]']);
    const entry = await lastAudit();
    expect(entry.action).toBe('view_chat');
    expect(entry.targetLabel).toContain(a.talkieId);
  });

  it('a verified phone number alone is not a verification request', async () => {
    const [phoneOnly, waiting] = [await newUser(), await newUser()];
    await verifyPhone(phoneOnly.id, '+923001234567');
    await pool.query(`UPDATE users SET verification_status = 'pending' WHERE id = $1`, [waiting.id]);
    expect((await admin.listVerifications()).map((u) => u.id)).toEqual([waiting.id]);
    expect((await admin.getStats()).pendingVerifications).toBe(1);
  });

  it('daily numbers follow the time zone of the admin', async () => {
    const u = await newUser();
    // 01:30 today in Karachi is still yesterday in UTC.
    await pool.query(
      `UPDATE users SET created_at = (date_trunc('day', NOW() AT TIME ZONE 'Asia/Karachi') + INTERVAL '90 minutes') AT TIME ZONE 'Asia/Karachi' WHERE id = $1`,
      [u.id],
    );
    const { daily } = (await call('GET', '/stats?tz=Asia/Karachi')).body;
    expect(daily).toHaveLength(14);
    expect(daily.at(-1).signups).toBe(1);
    expect((await call('GET', '/stats?tz=nonsense')).status).toBe(200);
  });

  it('coin history shows every change, and a slip of the finger is refused', async () => {
    const u = await newUser();
    expect((await call('POST', `/users/${u.id}/coins`, { amount: 50, description: 'sorry' })).body.balance).toBe(50);
    expect((await call('POST', `/users/${u.id}/coins`, { amount: 5_000_000 })).status).toBe(400);
    const overview = (await call('GET', `/users/${u.id}/coin-overview`)).body;
    expect(overview.purchases).toEqual([]);
    expect(overview.history.map((t: any) => [t.amount, t.description])).toEqual([[50, 'sorry']]);
  });

  it('settings that would lock everybody out are refused', async () => {
    const save = (body: unknown) => call('PATCH', '/app-config', body);
    expect((await save({ minAppVersion: '2.0.0', latestAppVersion: '1.10.0' })).status).toBe(400);
    expect((await save({ minAppVersion: 'abc' })).status).toBe(400);
    expect((await save({ androidStoreUrl: 'javascript:alert(1)' })).status).toBe(400);
    const ok = await save({ minAppVersion: '1.9.0', latestAppVersion: '1.10.0' });
    expect([ok.status, ok.body.settings.minAppVersion]).toEqual([200, '1.9.0']);
    await save({ minAppVersion: '', latestAppVersion: '' });
  });
});
