import { describe, it, expect, vi, beforeEach } from 'vitest';

const consumeMock = vi.fn().mockResolvedValue(undefined);
const getMock = vi.fn().mockResolvedValue({
  data: {
    orderId: 'GPA.test-order',
    productId: 'coins_500',
    purchaseState: 0,
    consumptionState: 0,
  },
});

vi.mock('googleapis', () => ({
  google: {
    auth: {
      GoogleAuth: vi.fn().mockImplementation(() => ({})),
    },
    androidpublisher: vi.fn(() => ({
      purchases: {
        products: {
          get: getMock,
          consume: consumeMock,
        },
      },
    })),
  },
}));

describe('playBillingService', () => {
  beforeEach(() => {
    vi.resetModules();
    consumeMock.mockClear();
    getMock.mockClear();
    process.env.GOOGLE_PLAY_PACKAGE_NAME = 'com.talkienest.app';
    process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON = JSON.stringify({
      client_email: 'test@test.iam.gserviceaccount.com',
      private_key: '-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----\n',
    });
  });

  it('verifyGooglePlayPurchase returns purchase data', async () => {
    const { verifyGooglePlayPurchase, resetPlayBillingAuthForTests } = await import(
      '../server/services/playBillingService.js'
    );
    resetPlayBillingAuthForTests();

    const result = await verifyGooglePlayPurchase('coins_500', 'real_token_abc');
    expect(result.productId).toBe('coins_500');
    expect(result.purchaseState).toBe(0);
    expect(getMock).toHaveBeenCalled();
  });

  it('consumeGooglePlayPurchase calls Android Publisher consume API', async () => {
    const { consumeGooglePlayPurchase, resetPlayBillingAuthForTests } = await import(
      '../server/services/playBillingService.js'
    );
    resetPlayBillingAuthForTests();

    await consumeGooglePlayPurchase('coins_500', 'real_token_abc');
    expect(consumeMock).toHaveBeenCalledWith({
      packageName: 'com.talkienest.app',
      productId: 'coins_500',
      token: 'real_token_abc',
    });
  });
});
