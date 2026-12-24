/** Phase 9: Invite Friends pays both people once, and only for real new phone numbers. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pool } from '../server/db/pool.js';
import { settleReferral } from '../server/services/referralService.js';
import { requestApp } from './helpers/http.js';
import {
  app, connect, newUser, prepareServices, resetClients, saw, startStack, stopStack, waitFor, type TestUser,
} from './helpers/stack.js';

const servicesAvailable = await prepareServices();

const auth = (u: TestUser) => ({ Authorization: `Bearer ${u.token}` });
const invites = async (u: TestUser) => (await requestApp<any>(app, 'GET', '/api/invites', { headers: auth(u) })).body;
const useCode = (u: TestUser, code: string) => requestApp<any>(app, 'POST', '/api/invites/use-code', {
  headers: auth(u), body: { code },
});
const coins = async (u: TestUser) => (
  await pool.query('SELECT coins_balance FROM users WHERE id = $1', [u.id])
).rows[0].coins_balance;

let phones = 0;
async function verifyPhone(u: TestUser, phone?: string): Promise<string> {
  phones += 1;
  const number = phone ?? `+92300${String(1_000_000 + phones)}`;
  await pool.query(
    'UPDATE users SET verification_phone = $2, verification_phone_verified_at = NOW() WHERE id = $1', [u.id, number],
  );
  await settleReferral(u.id);
  return number;
}

describe.skipIf(!servicesAvailable)('invite friends', () => {
  beforeAll(startStack, 60_000);
  beforeEach(resetClients);
  afterAll(stopStack);

  it('gives everybody one lasting code', async () => {
    const u = await newUser();
    const { code } = await invites(u);
    expect(code).toMatch(/^[A-Z2-9]{7}$/);
    expect((await invites(u)).code).toBe(code);
  });

  it('pays both people after the friend verified a phone, once, and tells the inviter at once', async () => {
    const [inviter, friend] = [await newUser(), await newUser()];
    const { code } = await invites(inviter);
    const socket = await connect(inviter);
    const accepted = await useCode(friend, ` ${code.slice(0, 3).toLowerCase()}-${code.slice(3)} `);
    expect(accepted.body).toMatchObject({ canUseCode: false, usedCode: 'joined' });
    expect(await invites(inviter)).toMatchObject({ invited: 1, rewarded: 0, coinsEarned: 0 });
    expect([await coins(inviter), await coins(friend)]).toEqual([0, 0]);

    await verifyPhone(friend);
    await Promise.all([settleReferral(friend.id), settleReferral(friend.id)]);
    expect([await coins(inviter), await coins(friend)]).toEqual([300, 200]);
    await waitFor(() => saw(socket, 'coins_updated').length === 1, 'the new balance');
    expect(saw(socket, 'coins_updated')[0].data).toEqual({ balance: 300 });
    expect((await invites(inviter)).friends).toMatchObject([{ status: 'rewarded', coins: 300 }]);
  });

  it('accepts a code at sign-up, and refuses a wrong one before the account is made', async () => {
    const inviter = await newUser();
    const { code } = await invites(inviter);
    const signUp = (inviteCode: string, customUserId: string) => requestApp<any>(app, 'POST', '/api/auth/register', {
      body: { fullName: 'Nadia', age: 25, gender: 'Female', password: 'secret1234', customUserId, inviteCode },
    });
    const wrong = await signUp('WRONG23', 'Nadia_wrong');
    expect(wrong.status).toBe(400);
    expect(wrong.body.error).toMatch(/invite code does not exist/);
    expect((await pool.query("SELECT 1 FROM users WHERE user_id ILIKE 'Nadia_wrong%'")).rowCount).toBe(0);
    expect((await signUp(code, 'Nadia_right')).status).toBe(200);
    expect((await invites(inviter)).friends).toMatchObject([{ name: 'Nadia', status: 'joined' }]);
  });

  it('refuses the own code, a second code, an older account, and an older friend', async () => {
    const [first, second, late] = [await newUser(), await newUser(), await newUser()];
    const [a, b] = [(await invites(first)).code, (await invites(second)).code];
    expect((await useCode(first, a)).body.error).toMatch(/own code/);
    expect((await useCode(second, a)).status).toBe(200);
    expect((await useCode(second, a)).body.error).toMatch(/already used/);
    // Two people cannot invite each other.
    expect((await useCode(first, b)).status).toBe(400);
    await pool.query("UPDATE users SET created_at = NOW() - INTERVAL '8 days' WHERE id = $1", [late.id]);
    expect((await invites(late)).canUseCode).toBe(false);
    expect((await useCode(late, a)).body.error).toMatch(/new accounts/);
  });

  it('does not pay for a phone number that was used before, even by a deleted account', async () => {
    const inviter = await newUser();
    const { code } = await invites(inviter);
    const own = await verifyPhone(inviter);
    const [self, friend, again] = [await newUser(), await newUser(), await newUser()];
    for (const u of [self, friend, again]) await useCode(u, code);
    await verifyPhone(self, own);
    expect(await coins(inviter)).toBe(0);
    const phone = await verifyPhone(friend);
    await pool.query('DELETE FROM users WHERE id = $1', [friend.id]);
    await verifyPhone(again, phone);
    expect(await coins(inviter)).toBe(300);
    expect(await coins(again)).toBe(0);
    expect(await invites(inviter)).toMatchObject({ invited: 3, rewarded: 1, coinsEarned: 300 });
    expect((await invites(inviter)).friends.map((f: { name: string }) => f.name)).toContain('Deleted account');
  });

  it('pays the bonus goal exactly once when friends finish at the same moment', async () => {
    const inviter = await newUser();
    const { code } = await invites(inviter);
    const friends = [await newUser(), await newUser(), await newUser(), await newUser()];
    for (const f of friends) await useCode(f, code);
    await Promise.all(friends.map((f) => verifyPhone(f)));
    expect(await coins(inviter)).toBe(4 * 300 + 300);
    expect(await invites(inviter)).toMatchObject({ rewarded: 4, coinsEarned: 1500 });
  });

  it('opens the app with the code from the shared page', async () => {
    const page = await requestApp<string>(app, 'GET', '/invite/ABC2345', { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 12)' } });
    expect(String(page.body)).toContain('href="intent://invite/ABC2345#Intent;scheme=talkienest;package=com.talkienest.app;');
    const other = await requestApp<string>(app, 'GET', '/invite/ABC2345');
    expect(String(other.body)).not.toContain('intent://');
  });

  it('shows the code on the shared page and never echoes anything else', async () => {
    const page = await requestApp<string>(app, 'GET', '/invite/abc2345');
    expect(page.status).toBe(200);
    expect(String(page.body)).toContain('ABC2345');
    const odd = await requestApp<string>(app, 'GET', '/invite/%3Cscript%3Ex');
    expect(String(odd.body)).toContain('SCRIPTX');
    expect(String(odd.body)).not.toMatch(/<script/i);
  });
});
