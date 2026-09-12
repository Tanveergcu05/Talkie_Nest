import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

describe('mobile native-module boot guards', () => {
  it('does not statically import react-native-iap (NitroModules crashes Expo Go)', () => {
    const src = readFileSync(join(ROOT, 'mobile/src/services/iapService.ts'), 'utf8');
    expect(src).not.toMatch(/^\s*import \{[^}]*\} from ['"]react-native-iap['"]/m);
    expect(src).toContain("require('react-native-iap')");
    expect(src).toMatch(/appOwnership === 'expo'/);
    expect(src).toMatch(/executionEnvironment === 'storeClient'/);
  });

  it('loads AdMob through a guarded require, not a static import', () => {
    const src = readFileSync(join(ROOT, 'mobile/src/services/admobService.ts'), 'utf8');
    expect(src).not.toMatch(/from ['"]react-native-google-mobile-ads['"]/);
    expect(src).toContain("require('react-native-google-mobile-ads')");
  });

  it('uses Google test ad units on local builds, not __DEV__', () => {
    const src = readFileSync(join(ROOT, 'mobile/src/constants/admob.ts'), 'utf8');
    expect(src).toContain('IS_STORE_BUILD');
    expect(src).toContain('USE_TEST_ADS');
    expect(src).not.toMatch(/__DEV__\s*\?\s*TEST_BANNER/);
    expect(src).toContain('ca-app-pub-3940256099942544/6300978111');
    expect(src).toContain('ca-app-pub-3940256099942544/5224354917');
  });

  it('disables EAS Updates for local/dev so Metro is not raced by OTA download', () => {
    const src = readFileSync(join(ROOT, 'mobile/app.config.ts'), 'utf8');
    expect(src).toMatch(/enabled:\s*isStoreBuild/);
    expect(src).toMatch(/checkAutomatically:\s*isStoreBuild \? 'ON_LOAD' : 'NEVER'/);
  });
});
