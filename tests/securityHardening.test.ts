import { describe, it, expect, beforeAll } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore, setUseMemoryStoreForTests } from '../server/store/memory.js';
import { loginUser } from '../server/services/authService.js';
import { submitVerification } from '../server/services/verificationService.js';
import { submitReport, isChatParticipant } from '../server/services/chatService.js';
import { ACCOUNT_RESTRICTED_ADMIN_MESSAGE } from '../server/services/accountService.js';
import { validateCoinLoadAmount, validateVerificationSubmission } from '../server/utils/validation.js';
import { createAppChecker, api } from './helpers/appFactory.js';
import { env } from '../server/config/env.js';

const SAMPLE_IMAGE = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA8A/9k=';

beforeAll(() => {
  setUseMemoryStoreForTests(true);
});

describe('security hardening', () => {
  it('blocks flagged users at login', async () => {
    const user = memoryStore.register({
      fullName: 'FlaggedLogin',
      age: 25,
      gender: 'Male',
      interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
    memoryStore.setFlagged(user.id, true);
    await expect(loginUser(user.user_id, 'pass1234')).rejects.toThrow(ACCOUNT_RESTRICTED_ADMIN_MESSAGE);
  });

  it('verification submission stays pending until admin approval', async () => {
    const user = memoryStore.register({
      fullName: 'PendingVerify',
      age: 22,
      gender: 'Female',
      interests: ['Art'],
      passwordHash: hashPassword('pass1234'),
    });
    memoryStore.markPhoneVerified(user.id, '+12025551234');
    const result = await submitVerification(user.id, {
      phone: '+12025551234',
      idCardBase64: SAMPLE_IMAGE,
      idCardBackBase64: SAMPLE_IMAGE,
      selfieBase64: SAMPLE_IMAGE,
    });
    expect(result.isVerified).toBe(false);
    expect(result.verificationStatus).toBe('pending');
  });

  it('validates coin load amounts', () => {
    expect(validateCoinLoadAmount(0).ok).toBe(false);
    expect(validateCoinLoadAmount(10_001).ok).toBe(false);
    const valid = validateCoinLoadAmount(500);
    expect(valid).toEqual({ ok: true, amount: 500 });
  });

  it('validates verification payloads', () => {
    expect(() => validateVerificationSubmission({ phone: '123', idCardBase64: SAMPLE_IMAGE, selfieBase64: SAMPLE_IMAGE }))
      .toThrow(/phone/i);
    expect(() => validateVerificationSubmission({ phone: '+12025551234', idCardBase64: '', selfieBase64: SAMPLE_IMAGE }))
      .toThrow(/front of your ID card/i);
  });

  it('isChatParticipant restricts room access to chat members', () => {
    const chat = { user_a_id: 'user-a', user_b_id: 'user-b', mode: 'p2p' };
    expect(isChatParticipant(chat, 'user-a')).toBe(true);
    expect(isChatParticipant(chat, 'user-b')).toBe(true);
    expect(isChatParticipant(chat, 'stranger')).toBe(false);
  });

  it('rejects admin requests with invalid key (timing-safe compare)', async () => {
    const app = createAppChecker();
    const bad = await api(app, 'GET', '/api/admin/stats', { adminKey: 'not-the-real-admin-key' });
    expect(bad.status).toBe(401);
    const ok = await api(app, 'GET', '/api/admin/stats', { adminKey: env.adminKey });
    expect(ok.status).toBe(200);
  });

  it('auto-flags and restricts after repeated reports', async () => {
    const reported = memoryStore.register({
      fullName: 'ReportedUser',
      age: 30,
      gender: 'Male',
      interests: ['Sports'],
      passwordHash: hashPassword('pass1234'),
    });
    const reporters = ['Rep1', 'Rep2', 'Rep3', 'Rep4', 'Rep5'].map((name) =>
      memoryStore.register({
        fullName: name,
        age: 28,
        gender: 'Male',
        interests: ['Music'],
        passwordHash: hashPassword('pass1234'),
      }),
    );
    for (const reporter of reporters) {
      await submitReport(reporter.id, reported.id, null, 'Inappropriate behavior');
    }
    expect(memoryStore.isFlagged(reported.id)).toBe(true);
  });
});
