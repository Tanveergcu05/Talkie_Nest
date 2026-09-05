import { describe, it, expect } from 'vitest';
import { validateMobileRelease } from '../scripts/mobileReleaseRules.mjs';

describe('validateMobileRelease (Phase 8)', () => {
  it('passes for current mobile release config', () => {
    const { ok, errors } = validateMobileRelease({ root: process.cwd() });
    expect(errors, errors.join('\n')).toEqual([]);
    expect(ok).toBe(true);
  });

  it('fails when production EXPO_PUBLIC_API_URL uses HTTP', () => {
    const eas = JSON.stringify({
      cli: { version: '>= 16.0.0', appVersionSource: 'remote' },
      build: {
        base: { node: '22.14.0' },
        development: {},
        preview: {
          distribution: 'internal',
          android: { buildType: 'apk' },
          env: {
            APP_VARIANT: 'preview',
            EXPO_PUBLIC_API_URL: 'http://192.168.1.1:3000',
            GOOGLE_SERVICES_JSON: './google-services.json',
          },
        },
        production: {
          distribution: 'store',
          android: { buildType: 'app-bundle' },
          autoIncrement: true,
          env: {
            APP_VARIANT: 'production',
            EXPO_PUBLIC_API_URL: 'http://insecure.example.com',
            EXPO_PUBLIC_PRIVACY_POLICY_URL: 'https://x/privacy',
            EXPO_PUBLIC_TERMS_OF_SERVICE_URL: 'https://x/terms',
            GOOGLE_SERVICES_JSON: './google-services.json',
          },
        },
      },
      submit: {
        production: {
          android: { serviceAccountKeyPath: './store/google-play-service-account.json' },
        },
      },
    });

    const { ok, errors } = validateMobileRelease({
      root: process.cwd(),
      easOnly: true,
      readOverride: (rel: string) => {
        if (rel === 'mobile/eas.json') return eas;
        return null;
      },
    });
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('HTTPS'))).toBe(true);
  });
});
