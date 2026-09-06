import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  REQUIRED_ANDROID_PERMISSIONS,
  FORBIDDEN_ANDROID_PERMISSIONS,
  BLOCKED_ANDROID_PERMISSIONS,
  REQUIRED_IOS_USAGE_KEYS,
  FORBIDDEN_IOS_USAGE_KEYS,
  PERMISSION_COPY,
  REQUIRED_RUNTIME_FEATURES,
  blockedPermissionCopy,
  runPermissionScenario,
  validateAppConfigPermissions,
} from '../scripts/permissionPolicy.mjs';
import { validateMobileRelease } from '../scripts/mobileReleaseRules.mjs';

const root = process.cwd();
const appConfig = readFileSync(join(root, 'mobile/app.config.ts'), 'utf8');
const mobileCopy = readFileSync(join(root, 'mobile/src/utils/permissionPolicy.ts'), 'utf8');
const gate = readFileSync(join(root, 'mobile/src/utils/permissionGate.ts'), 'utf8');
const notifications = readFileSync(join(root, 'mobile/src/services/notificationService.ts'), 'utf8');
const appTsx = readFileSync(join(root, 'mobile/src/App.tsx'), 'utf8');

const MATRIX_EVENTS = {
  allow: ['first_request', 'allow', 'restart', 'retry_feature'],
  deny: ['first_request', 'deny', 'retry_feature'],
  permanentlyDeny: ['first_request', 'permanently_deny', 'retry_feature'],
  revokeRestart: ['first_request', 'allow', 'revoke_from_settings', 'restart', 'retry_feature'],
} as const;

describe('permission declarations (app.config)', () => {
  it('matches the required Android / iOS set and blocks unused dangerous permissions', () => {
    const { ok, errors } = validateAppConfigPermissions(appConfig);
    expect(errors, errors.join('\n')).toEqual([]);
    expect(ok).toBe(true);
  });

  it('does not add permissions the app does not need', () => {
    const { ok, errors } = validateAppConfigPermissions(appConfig);
    expect(ok, errors.join('\n')).toBe(true);
    for (const perm of FORBIDDEN_ANDROID_PERMISSIONS) {
      expect(errors.some((e) => e.includes(perm))).toBe(false);
    }
    for (const key of FORBIDDEN_IOS_USAGE_KEYS) {
      expect(appConfig).not.toContain(key);
    }
  });

  it('keeps camera, microphone, photos, and notification usage strings', () => {
    for (const key of REQUIRED_IOS_USAGE_KEYS) {
      expect(appConfig).toContain(key);
    }
    expect(appConfig).toContain('profile photos, chat media, and identity verification');
    expect(appConfig).toContain('microphone only to record video in chat');
    expect(REQUIRED_ANDROID_PERMISSIONS).toContain('CAMERA');
    expect(REQUIRED_ANDROID_PERMISSIONS).toContain('RECORD_AUDIO');
    expect(REQUIRED_ANDROID_PERMISSIONS).toContain('POST_NOTIFICATIONS');
    expect(REQUIRED_ANDROID_PERMISSIONS).not.toContain('READ_MEDIA_AUDIO');
    for (const perm of BLOCKED_ANDROID_PERMISSIONS) {
      expect(appConfig).toContain(perm);
    }
  });

  it('is enforced by mobile release validation', () => {
    const { ok, errors } = validateMobileRelease({ root });
    expect(errors.filter((e) => e.includes('permission') || e.includes('infoPlist') || e.includes('expo-image-picker')), errors.join('\n')).toEqual([]);
    expect(ok).toBe(true);
  });

  it('rejects unused READ_MEDIA_AUDIO and location usage strings', () => {
    const bad = appConfig
      .replace("'POST_NOTIFICATIONS',", "'POST_NOTIFICATIONS',\n      'READ_MEDIA_AUDIO',")
      + '\nNSLocationWhenInUseUsageDescription: "track you",\n';
    const { ok, errors } = validateAppConfigPermissions(bad);
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('READ_MEDIA_AUDIO'))).toBe(true);
    expect(errors.some((e) => e.includes('NSLocationWhenInUseUsageDescription'))).toBe(true);
  });
});

describe('permission copy stays in sync', () => {
  it('mobile permissionPolicy.ts contains the same user-facing strings as the CI policy', () => {
    for (const feature of REQUIRED_RUNTIME_FEATURES) {
      expect(mobileCopy).toContain(PERMISSION_COPY[feature].title);
      expect(mobileCopy).toContain(PERMISSION_COPY[feature].denied);
      expect(mobileCopy).toContain(PERMISSION_COPY[feature].blocked);
    }
    expect(mobileCopy).toContain(PERMISSION_COPY.settingsAndroid);
    expect(mobileCopy).toContain(PERMISSION_COPY.settingsIos);
  });

  it('blocked copy offers Settings only when the user cannot be asked again', () => {
    const denied = blockedPermissionCopy('camera', { canAskAgain: true, platform: 'android' });
    expect(denied.message).toBe(PERMISSION_COPY.camera.denied);
    expect(denied.message).not.toContain(PERMISSION_COPY.settingsAndroid);

    const blocked = blockedPermissionCopy('camera', { canAskAgain: false, platform: 'android' });
    expect(blocked.message).toContain(PERMISSION_COPY.camera.blocked);
    expect(blocked.message).toContain(PERMISSION_COPY.settingsAndroid);

    const blockedIos = blockedPermissionCopy('notifications', { canAskAgain: false, platform: 'ios' });
    expect(blockedIos.message).toContain(PERMISSION_COPY.settingsIos);
  });
});

describe('permission runtime handling (no crash, explain, degrade)', () => {
  it('does not prompt for notifications on boot', () => {
    expect(notifications).toContain('prompt: opts?.prompt === true');
    expect(notifications).toContain('ensureNotificationPermission({ prompt: false })');
    expect(appTsx).toMatch(/registerForPushNotifications\(\)/);
    expect(appTsx).not.toMatch(/registerForPushNotifications\(\s*\{\s*prompt:\s*true/);
  });

  it('opens Settings from the permission gate when access is permanently denied', () => {
    expect(gate).toContain("confirmLabel: 'Open Settings'");
    expect(gate).toContain('Linking.openSettings');
    expect(gate).toContain('never crash');
  });

  it.each(REQUIRED_RUNTIME_FEATURES)('%s: allow → restart → retry stays available and never crashes', (feature) => {
    const { log } = runPermissionScenario(feature, [...MATRIX_EVENTS.allow]);
    for (const row of log) {
      expect(row.crashes).toBe(false);
      expect(row.appUsable).toBe(true);
    }
    const last = log[log.length - 1];
    expect(last.featureAvailable).toBe(true);
    expect(last.degradesSafely).toBe(false);
  });

  it.each(REQUIRED_RUNTIME_FEATURES)('%s: deny → retry explains and degrades without crashing', (feature) => {
    const { log } = runPermissionScenario(feature, [...MATRIX_EVENTS.deny]);
    for (const row of log) {
      expect(row.crashes).toBe(false);
      expect(row.appUsable).toBe(true);
    }
    const last = log[log.length - 1];
    expect(last.featureAvailable).toBe(false);
    expect(last.showsExplanation).toBe(true);
    expect(last.degradesSafely).toBe(true);
    expect(last.offersOpenSettings).toBe(false);
  });

  it.each(REQUIRED_RUNTIME_FEATURES)('%s: permanently deny → retry offers Settings', (feature) => {
    const { log } = runPermissionScenario(feature, [...MATRIX_EVENTS.permanentlyDeny]);
    const last = log[log.length - 1];
    expect(last.crashes).toBe(false);
    expect(last.appUsable).toBe(true);
    expect(last.featureAvailable).toBe(false);
    expect(last.showsExplanation).toBe(true);
    expect(last.offersOpenSettings).toBe(true);
    expect(last.degradesSafely).toBe(true);
  });

  it.each(REQUIRED_RUNTIME_FEATURES)('%s: revoke in Settings → restart → retry stays degraded', (feature) => {
    const { log } = runPermissionScenario(feature, [...MATRIX_EVENTS.revokeRestart]);
    const afterRevoke = log.find((row) => row.event === 'revoke_from_settings');
    const afterRestart = log.find((row) => row.event === 'restart');
    const last = log[log.length - 1];
    expect(afterRevoke?.status).toBe('blocked');
    expect(afterRestart?.status).toBe('blocked');
    expect(last.crashes).toBe(false);
    expect(last.appUsable).toBe(true);
    expect(last.featureAvailable).toBe(false);
    expect(last.offersOpenSettings).toBe(true);
  });
});

describe('permission matrix coverage', () => {
  it('covers first request, allow, deny, permanent deny, revoke, restart, retry for every required feature', () => {
    const requiredEvents = [
      'first_request',
      'allow',
      'deny',
      'permanently_deny',
      'revoke_from_settings',
      'restart',
      'retry_feature',
    ];
    for (const feature of REQUIRED_RUNTIME_FEATURES) {
      const seen = new Set<string>();
      for (const events of Object.values(MATRIX_EVENTS)) {
        const { log } = runPermissionScenario(feature, [...events]);
        for (const row of log) seen.add(row.event);
      }
      for (const event of requiredEvents) {
        expect(seen.has(event), `${feature} missing ${event}`).toBe(true);
      }
    }
  });
});
