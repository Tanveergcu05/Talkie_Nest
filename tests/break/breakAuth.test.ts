import { describe, expect, it } from 'vitest';
import { createAppChecker, api, registerUser, TEST_PASSWORD } from '../helpers/appFactory.js';
import { memoryStore } from '../../server/store/memory.js';
import { ACCOUNT_RESTRICTED_MESSAGE } from '../../server/services/accountService.js';

const app = createAppChecker();

describe('break: auth empty / null / invalid / long / unicode', () => {
  it('accepts displayName as a fullName alias with a policy-compliant password', async () => {
    const res = await api<{ token: string; user: { displayName: string } }>(app, 'POST', '/api/auth/register', {
      body: {
        displayName: 'Alias User',
        age: 25,
        gender: 'Male',
        interests: ['Music'],
        password: TEST_PASSWORD,
      },
    });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.displayName).toBe('Alias User');
  });

  it('rejects empty body, missing fields, and nulls with 400 (not 500)', async () => {
    const empty = await api(app, 'POST', '/api/auth/register');
    expect(empty.status).toBe(400);
    expect((empty.body as { error: string }).error).toMatch(/fullName/i);

    const nulls = await api(app, 'POST', '/api/auth/register', {
      body: { fullName: null, age: null, interests: null, password: null },
    });
    expect(nulls.status).toBe(400);

    const loginEmpty = await api(app, 'POST', '/api/auth/login');
    expect(loginEmpty.status).toBe(400);

    const loginNull = await api(app, 'POST', '/api/auth/login', {
      body: { displayName: null, password: null },
    });
    expect(loginNull.status).toBe(400);
  });

  it('rejects whitespace-only display name and password', async () => {
    const reg = await api(app, 'POST', '/api/auth/register', {
      body: {
        fullName: '   ',
        age: 22,
        gender: 'Female',
        interests: ['Music'],
        password: TEST_PASSWORD,
      },
    });
    expect(reg.status).toBe(400);

    const login = await api(app, 'POST', '/api/auth/login', {
      body: { displayName: '   ', password: TEST_PASSWORD },
    });
    expect(login.status).toBe(400);
  });

  it('rejects missing age, underage, over-max, NaN, and non-integer age instead of defaulting to 24', async () => {
    const base = {
      fullName: 'Age Probe',
      gender: 'Male',
      interests: ['Music'],
      password: TEST_PASSWORD,
    };
    for (const age of [undefined, 0, 17, 121, 18.5, 'abc', Number.NaN, Number.POSITIVE_INFINITY]) {
      const res = await api(app, 'POST', '/api/auth/register', {
        body: { ...base, fullName: `Age ${String(age)}`, age },
      });
      expect(res.status, `age=${String(age)}`).toBe(400);
      expect((res.body as { error: string }).error).toMatch(/age/i);
    }

    const ok = await api<{ user: { age: number } }>(app, 'POST', '/api/auth/register', {
      body: { ...base, fullName: 'Adult Eighteen', age: 18 },
    });
    expect(ok.status).toBe(200);
    expect(ok.body.user.age).toBe(18);
  });

  it('rejects missing interests, non-arrays, too many, and oversized tags', async () => {
    const base = { fullName: 'Interest Probe', age: 21, gender: 'Female', password: TEST_PASSWORD };
    const missing = await api(app, 'POST', '/api/auth/register', { body: base });
    expect(missing.status).toBe(400);
    expect((missing.body as { error: string }).error).toMatch(/interest/i);

    const notArray = await api(app, 'POST', '/api/auth/register', {
      body: { ...base, interests: 'Music' },
    });
    expect(notArray.status).toBe(400);

    const tooMany = await api(app, 'POST', '/api/auth/register', {
      body: { ...base, interests: ['a', 'b', 'c', 'd', 'e', 'f'] },
    });
    expect(tooMany.status).toBe(400);

    const huge = await api(app, 'POST', '/api/auth/register', {
      body: { ...base, interests: ['x'.repeat(80)] },
    });
    expect(huge.status).toBe(400);
  });

  it('rejects extremely long display names and accepts unicode / emoji / special characters', async () => {
    const long = await api(app, 'POST', '/api/auth/register', {
      body: {
        fullName: '🔥'.repeat(101),
        age: 24,
        gender: 'Male',
        interests: ['Music'],
        password: TEST_PASSWORD,
      },
    });
    expect(long.status).toBe(400);

    const uni = await api<{ user: { displayName: string } }>(app, 'POST', '/api/auth/register', {
      body: {
        fullName: '李明 <Nest> 🐣',
        age: 24,
        gender: 'Female',
        interests: ['旅行', '☕'],
        password: TEST_PASSWORD,
      },
    });
    expect(uni.status).toBe(200);
    expect(uni.body.user.displayName).toBe('李明 <Nest> 🐣');
  });

  it('rejects non-string passwords instead of throwing 500', async () => {
    const res = await api(app, 'POST', '/api/auth/register', {
      body: {
        fullName: 'Num Pass',
        age: 24,
        gender: 'Male',
        interests: ['Music'],
        password: 12345678,
      },
    });
    expect(res.status).toBe(400);
  });

  it('PATCH /me rejects null displayName, invalid age, and empty updates with 400', async () => {
    const { token } = await registerUser(app, 'Patch Target');
    const nullName = await api(app, 'PATCH', '/api/auth/me', {
      token,
      body: { displayName: null },
    });
    expect(nullName.status).toBe(400);

    const badAge = await api(app, 'PATCH', '/api/auth/me', { token, body: { age: Number.NaN } });
    expect(badAge.status).toBe(400);

    const empty = await api(app, 'PATCH', '/api/auth/me', { token, body: {} });
    expect(empty.status).toBe(400);
  });

  it('duplicate Talkie ID submissions return 400, not a 500 race crash', async () => {
    const first = await registerUser(app, 'Id Owner', { customUserId: 'TN-BREAK01' });
    expect(first.user.userId.toUpperCase()).toContain('TN-BREAK01');

    const dupes = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        api(app, 'POST', '/api/auth/register', {
          body: {
            fullName: `Racer ${i}`,
            age: 22,
            gender: 'Male',
            interests: ['Music'],
            password: TEST_PASSWORD,
            customUserId: 'TN-BREAK01',
          },
        }),
      ),
    );
    expect(dupes.every((r) => r.status === 400)).toBe(true);
  });
});

describe('break: authz / lifecycle', () => {
  it('denies missing, malformed, and garbage tokens', async () => {
    expect((await api(app, 'GET', '/api/auth/me')).status).toBe(401);
    expect((await api(app, 'GET', '/api/auth/me', { headers: { Authorization: 'Bearer' } })).status).toBe(401);
    expect((await api(app, 'GET', '/api/auth/me', { token: 'not-a-jwt' })).status).toBe(401);
  });

  it('revokes access when the account is flagged (permission revocation)', async () => {
    const { token, user } = await registerUser(app, 'About To Ban');
    memoryStore.setFlagged(user.id, true);
    const res = await api(app, 'GET', '/api/auth/me', { token });
    expect(res.status).toBe(403);
    expect((res.body as { error: string }).error).toBe(ACCOUNT_RESTRICTED_MESSAGE);
  });

  it('survives app-restart style reuse of the same token', async () => {
    const { token, user } = await registerUser(app, 'Restart User');
    const again = await api<{ user: { id: string } }>(app, 'GET', '/api/auth/me', { token });
    expect(again.status).toBe(200);
    expect(again.body.user.id).toBe(user.id);
  });
});
