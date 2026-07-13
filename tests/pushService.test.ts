import { describe, it, expect, vi, afterEach } from 'vitest';
import * as pushService from '../server/services/pushService.js';
import { memoryStore } from '../server/store/memory.js';

const validToken = 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]';

function registerUser(name: string) {
  return memoryStore.register({
    fullName: name,
    age: 25,
    gender: 'Male',
    interests: ['Music'],
    passwordHash: 'hash',
  });
}

describe('pushService', () => {
  it('rejects invalid push token format on save', async () => {
    const user = registerUser('PushReject');
    await expect(pushService.savePushToken(user.id, 'not-a-real-token')).rejects.toThrow(/invalid/i);
  });

  it('saves and retrieves a valid Expo push token', async () => {
    const user = registerUser('PushSave');
    await pushService.savePushToken(user.id, validToken);
    const token = await pushService.getPushToken(user.id);
    expect(token).toBe(validToken);
  });

  it('clears token when saving null', async () => {
    const user = registerUser('PushClear');
    await pushService.savePushToken(user.id, validToken);
    await pushService.savePushToken(user.id, null);
    const token = await pushService.getPushToken(user.id);
    expect(token).toBeNull();
  });

  describe('sendPushToUser', () => {
    const originalFetch = global.fetch;

    afterEach(() => {
      global.fetch = originalFetch;
      vi.restoreAllMocks();
    });

    it('disables stale token when Expo returns DeviceNotRegistered', async () => {
      const user = registerUser('PushStale');
      await pushService.savePushToken(user.id, validToken);

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: {
            status: 'error',
            message: 'not registered',
            details: { error: 'DeviceNotRegistered' },
          },
        }),
      }) as typeof fetch;

      const sent = await pushService.sendPushToUser(user.id, {
        title: 'Test',
        body: 'Hello',
        data: { type: 'chat_invite' },
      });

      expect(sent).toBe(false);
      expect(await pushService.getPushToken(user.id)).toBeNull();
    });

    it('returns true when Expo accepts the push', async () => {
      const user = registerUser('PushOk');
      await pushService.savePushToken(user.id, validToken);

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: { status: 'ok', id: 'ticket-1' } }),
      }) as typeof fetch;

      const sent = await pushService.sendPushToUser(user.id, {
        title: 'Test',
        body: 'Hello',
        data: { type: 'match_found' },
      });

      expect(sent).toBe(true);
      expect(await pushService.getPushToken(user.id)).toBe(validToken);
    });
  });
});
