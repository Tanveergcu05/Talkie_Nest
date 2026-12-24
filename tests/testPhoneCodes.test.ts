/** The public codes of the test phone numbers must not work on a server that is open to the internet. */
import { afterEach, describe, expect, it } from 'vitest';
import { env } from '../server/config/env.js';
import { confirmFirebaseTestPhone } from '../server/services/otpService.js';

const config = env as { showTestCodes: boolean };
const before = config.showTestCodes;
afterEach(() => { config.showTestCodes = before; });

describe('test phone numbers', () => {
  it('are refused when test codes are hidden', async () => {
    config.showTestCodes = false;
    await expect(confirmFirebaseTestPhone('someone', '+923001234567', '123456')).rejects.toThrow('not available');
  });

  it('still check the code on a private test server', async () => {
    config.showTestCodes = true;
    await expect(confirmFirebaseTestPhone('someone', '+923001234567', '000000')).rejects.toThrow('Wrong code');
  });
});
