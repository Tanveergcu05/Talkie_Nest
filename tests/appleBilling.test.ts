import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

function encodeB64Url(obj: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(obj))
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function fakeJws(payload: Record<string, unknown>): string {
  return `${encodeB64Url({ alg: 'ES256' })}.${encodeB64Url(payload)}.sig`;
}

describe('appleBillingService', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);

    process.env.APPLE_BUNDLE_ID = 'com.talkienest.app';
    process.env.APPLE_KEY_ID = 'TESTKEY1';
    process.env.APPLE_ISSUER_ID = '00000000-0000-4000-8000-000000000001';
    // Minimal PEM placeholder — jwt.sign will fail unless we also mock jsonwebtoken
    process.env.APPLE_PRIVATE_KEY = 'test-private-key';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock('jsonwebtoken');
  });

  it('isAppleBillingConfigured is true when env is set', async () => {
    vi.doMock('jsonwebtoken', () => ({
      default: { sign: vi.fn(() => 'fake.jwt.token') },
    }));

    const { isAppleBillingConfigured, resetAppleBillingAuthForTests } = await import(
      '../server/services/appleBillingService.js'
    );
    resetAppleBillingAuthForTests();
    expect(isAppleBillingConfigured()).toBe(true);
  });

  it('verifyAppStorePurchase validates product via App Store Server API', async () => {
    vi.doMock('jsonwebtoken', () => ({
      default: { sign: vi.fn(() => 'fake.jwt.token') },
    }));

    const signedTx = fakeJws({
      transactionId: '1000000123456789',
      originalTransactionId: '1000000123456789',
      productId: 'coins_500',
      bundleId: 'com.talkienest.app',
      environment: 'Sandbox',
    });

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ signedTransactionInfo: signedTx }),
      text: async () => '',
    });

    const { verifyAppStorePurchase, resetAppleBillingAuthForTests } = await import(
      '../server/services/appleBillingService.js'
    );
    resetAppleBillingAuthForTests();

    const jwsToken = fakeJws({
      transactionId: '1000000123456789',
      productId: 'coins_500',
      bundleId: 'com.talkienest.app',
    });

    const result = await verifyAppStorePurchase('coins_500', jwsToken);
    expect(result.productId).toBe('coins_500');
    expect(result.transactionId).toBe('1000000123456789');
    expect(result.bundleId).toBe('com.talkienest.app');
    expect(fetchMock).toHaveBeenCalled();
    const calledUrl = String(fetchMock.mock.calls[0][0]);
    expect(calledUrl).toContain('/inApps/v1/transactions/1000000123456789');
  });

  it('rejects product mismatch', async () => {
    vi.doMock('jsonwebtoken', () => ({
      default: { sign: vi.fn(() => 'fake.jwt.token') },
    }));

    const signedTx = fakeJws({
      transactionId: '1000000999',
      productId: 'coins_3000',
      bundleId: 'com.talkienest.app',
      environment: 'Sandbox',
    });

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ signedTransactionInfo: signedTx }),
      text: async () => '',
    });

    const { verifyAppStorePurchase, resetAppleBillingAuthForTests } = await import(
      '../server/services/appleBillingService.js'
    );
    resetAppleBillingAuthForTests();

    await expect(
      verifyAppStorePurchase('coins_500', '1000000999'),
    ).rejects.toThrow(/does not match the requested product/i);
  });

  it('does not leak Apple API response bodies on failure', async () => {
    vi.doMock('jsonwebtoken', () => ({
      default: { sign: vi.fn(() => 'fake.jwt.token') },
    }));

    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ error: 'secret-apple-key-material' }),
      text: async () => '{"error":"secret-apple-key-material"}',
    });

    const { verifyAppStorePurchase, resetAppleBillingAuthForTests } = await import(
      '../server/services/appleBillingService.js'
    );
    resetAppleBillingAuthForTests();

    await expect(verifyAppStorePurchase('coins_500', '1000000123')).rejects.toThrow(
      /Could not verify this App Store purchase/i,
    );
    await expect(verifyAppStorePurchase('coins_500', '1000000123')).rejects.not.toThrow(/secret-apple/);
  });

  it('falls back to sandbox when production returns 404', async () => {
    vi.doMock('jsonwebtoken', () => ({
      default: { sign: vi.fn(() => 'fake.jwt.token') },
    }));

    const signedTx = fakeJws({
      transactionId: '2000000111',
      productId: 'coins_1200',
      bundleId: 'com.talkienest.app',
      environment: 'Sandbox',
    });

    fetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({}),
        text: async () => 'not found',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ signedTransactionInfo: signedTx }),
        text: async () => '',
      });

    const { verifyAppStorePurchase, resetAppleBillingAuthForTests } = await import(
      '../server/services/appleBillingService.js'
    );
    resetAppleBillingAuthForTests();

    const result = await verifyAppStorePurchase('coins_1200', '2000000111');
    expect(result.environment).toBe('Sandbox');
    expect(result.productId).toBe('coins_1200');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('throws when Apple credentials are missing', async () => {
    delete process.env.APPLE_KEY_ID;
    delete process.env.APPLE_ISSUER_ID;
    delete process.env.APPLE_PRIVATE_KEY;
    delete process.env.APPLE_PRIVATE_KEY_PATH;

    const { verifyAppStorePurchase, resetAppleBillingAuthForTests } = await import(
      '../server/services/appleBillingService.js'
    );
    resetAppleBillingAuthForTests();

    await expect(
      verifyAppStorePurchase('coins_500', '1000000123'),
    ).rejects.toThrow(/not configured/i);
  });
});
