import { describe, it, expect, beforeAll } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore, setUseMemoryStoreForTests } from '../server/store/memory.js';
import * as adminService from '../server/services/adminService.js';
import { submitVerification } from '../server/services/verificationService.js';

function registerUser(name: string) {
  return memoryStore.register({
    fullName: name,
    age: 25,
    gender: 'Male',
    interests: ['Music'],
    passwordHash: hashPassword('pass1234'),
  });
}

const SAMPLE_IMAGE = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA8A/9k=';

beforeAll(() => {
  setUseMemoryStoreForTests(true);
});

describe('adminService', () => {
  it('logAdminAction and getAuditLog record moderation events', async () => {
    const user = registerUser('AuditUser');
    await adminService.logAdminAction('ban', user.id, user.user_id, 'test ban');
    const entries = await adminService.getAuditLog(10);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries[0].action).toBe('ban');
    expect(entries[0].targetLabel).toBe(user.user_id);
  });

  it('banUser flags user and writes audit entry', async () => {
    const user = registerUser('BanTarget');
    const ok = await adminService.banUser(user.id);
    expect(ok).toBe(true);
    expect(memoryStore.isFlagged(user.id)).toBe(true);
    const entries = await adminService.getAuditLog(5);
    expect(entries.some((e) => e.action === 'ban' && e.targetId === user.id)).toBe(true);
  });

  it('setUserVerified approves pending verification', async () => {
    const user = registerUser('VerifyTarget');
    await submitVerification(user.id, {
      phone: '+12345678901',
      idCardBase64: SAMPLE_IMAGE,
      selfieBase64: SAMPLE_IMAGE,
    });
    const ok = await adminService.setUserVerified(user.id, true);
    expect(ok).toBe(true);
    const updated = memoryStore.adminGetUser(user.id);
    expect(updated?.isVerified).toBe(true);
    expect(updated?.verificationStatus).toBe('approved');
  });

  it('rejectVerification marks submission rejected', async () => {
    const user = registerUser('RejectTarget');
    await submitVerification(user.id, {
      phone: '+19876543210',
      idCardBase64: SAMPLE_IMAGE,
      selfieBase64: SAMPLE_IMAGE,
    });
    const ok = await adminService.rejectVerification(user.id);
    expect(ok).toBe(true);
    const updated = memoryStore.adminGetUser(user.id);
    expect(updated?.isVerified).toBe(false);
    expect(updated?.verificationStatus).toBe('rejected');
  });

  it('getVerificationDocs returns ID and selfie for admin review', async () => {
    const user = registerUser('DocsTarget');
    await submitVerification(user.id, {
      phone: '+15551234567',
      idCardBase64: SAMPLE_IMAGE,
      selfieBase64: SAMPLE_IMAGE,
    });
    const docs = await adminService.getVerificationDocs(user.id);
    expect(docs).not.toBeNull();
    expect(docs!.phone).toBe('+15551234567');
    expect(docs!.idCardDataUrl).toContain('data:image');
    expect(docs!.selfieDataUrl).toContain('data:image');
  });
});

describe('verification workflow', () => {
  it('submitVerification sets pending status without auto-approving', async () => {
    const user = registerUser('PendingUser');
    const result = await submitVerification(user.id, {
      phone: '+12025550123',
      idCardBase64: SAMPLE_IMAGE,
      selfieBase64: SAMPLE_IMAGE,
    });
    expect(result.isVerified).toBe(false);
    expect(result.verificationStatus).toBe('pending');
    const stored = memoryStore.getUser(user.id);
    expect(stored?.is_verified).toBe(false);
    expect(stored?.verification_status).toBe('pending');
    expect(stored?.verification_id_card).toBe(SAMPLE_IMAGE);
  });

  it('blocks duplicate pending submission', async () => {
    const user = registerUser('DupSubmit');
    await submitVerification(user.id, {
      phone: '+12025550999',
      idCardBase64: SAMPLE_IMAGE,
      selfieBase64: SAMPLE_IMAGE,
    });
    await expect(submitVerification(user.id, {
      phone: '+12025550999',
      idCardBase64: SAMPLE_IMAGE,
      selfieBase64: SAMPLE_IMAGE,
    })).rejects.toThrow('already under review');
  });
});
