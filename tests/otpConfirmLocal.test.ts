import { describe, expect, it } from 'vitest';
import { createAppChecker, registerUser, api } from './helpers/appFactory.js';

describe('local phone OTP confirm', () => {
  it('send + confirm works for the PK test number without Firebase device SMS', async () => {
    const app = createAppChecker();
    const { token } = await registerUser(app, 'Otp Local');
    const send = await api<{ provider?: string; devCode?: string; phone?: string }>(
      app,
      'POST',
      '/api/auth/verify/phone/send',
      { token, body: { phone: '03001234567' } },
    );
    expect(send.status).toBe(200);
    expect(send.body.provider).toBe('dev');
    expect(send.body.devCode).toBe('123456');

    const confirm = await api<{ phoneVerified?: boolean }>(
      app,
      'POST',
      '/api/auth/verify/phone/confirm',
      { token, body: { code: '123456' } },
    );
    expect(confirm.status).toBe(200);
    expect(confirm.body.phoneVerified).toBe(true);
  });
});
