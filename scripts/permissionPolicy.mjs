/**
 * TalkieNest permission policy — required vs unused, deny/revoke behavior.
 * Source of truth for CI tests. Keep strings in sync with
 * mobile/src/utils/permissionPolicy.ts.
 */

export const REQUIRED_ANDROID_PERMISSIONS = [
  'INTERNET',
  'CAMERA',
  'RECORD_AUDIO',
  'READ_MEDIA_IMAGES',
  'VIBRATE',
  'POST_NOTIFICATIONS',
];

/** Declared unused — must not appear in android.permissions. */
export const FORBIDDEN_ANDROID_PERMISSIONS = [
  'READ_MEDIA_AUDIO',
  'READ_MEDIA_VIDEO',
  'ACCESS_FINE_LOCATION',
  'ACCESS_COARSE_LOCATION',
  'ACCESS_BACKGROUND_LOCATION',
  'READ_CONTACTS',
  'WRITE_CONTACTS',
  'READ_SMS',
  'SEND_SMS',
  'READ_CALL_LOG',
  'READ_PHONE_STATE',
  'PROCESS_OUTGOING_CALLS',
  'BLUETOOTH_CONNECT',
  'BLUETOOTH_SCAN',
];

/** Strip even if a plugin merges them. */
export const BLOCKED_ANDROID_PERMISSIONS = [
  'android.permission.READ_MEDIA_AUDIO',
  'android.permission.READ_MEDIA_VIDEO',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_BACKGROUND_LOCATION',
  'android.permission.READ_CONTACTS',
  'android.permission.WRITE_CONTACTS',
  'android.permission.READ_SMS',
];

export const REQUIRED_IOS_USAGE_KEYS = [
  'NSCameraUsageDescription',
  'NSPhotoLibraryUsageDescription',
  'NSMicrophoneUsageDescription',
];

export const FORBIDDEN_IOS_USAGE_KEYS = [
  'NSLocationWhenInUseUsageDescription',
  'NSLocationAlwaysAndWhenInUseUsageDescription',
  'NSLocationAlwaysUsageDescription',
  'NSContactsUsageDescription',
  'NSBluetoothAlwaysUsageDescription',
  'NSBluetoothPeripheralUsageDescription',
  'NSMotionUsageDescription',
  'NSFaceIDUsageDescription',
];

export const PERMISSION_COPY = {
  camera: {
    title: 'Camera access needed',
    denied:
      'TalkieNest needs the camera for profile photos, chat media, and ID verification. You can keep chatting with text if you skip this.',
    blocked:
      'Camera is blocked for TalkieNest. Enable Camera in system Settings, then try again.',
  },
  photos: {
    title: 'Photo library access needed',
    denied:
      'TalkieNest uses your photo library to set a profile picture or upload ID photos. You can take a new photo instead.',
    blocked:
      'Photo library is blocked for TalkieNest. Enable Photos in system Settings, or take a new photo with the camera.',
  },
  microphone: {
    title: 'Microphone access needed',
    denied:
      'TalkieNest uses the microphone only to record video in chat. You can still send photos and text.',
    blocked:
      'Microphone is blocked, so chat video cannot include sound. Enable Microphone in system Settings to record video.',
  },
  notifications: {
    title: 'Notifications blocked',
    denied:
      'Match and message alerts stay off until you allow notifications. The rest of TalkieNest still works.',
    blocked:
      'Notifications are blocked for TalkieNest. Turn them on in system Settings to get match and message alerts.',
  },
  settingsAndroid: 'Settings → Apps → TalkieNest → Permissions',
  settingsIos: 'Settings → TalkieNest',
};

export const REQUIRED_RUNTIME_FEATURES = ['camera', 'photos', 'microphone', 'notifications'];

export function blockedPermissionCopy(feature, { canAskAgain, platform }) {
  const entry = PERMISSION_COPY[feature];
  if (!entry) throw new Error(`Unknown permission feature: ${feature}`);
  const hint = platform === 'ios' ? PERMISSION_COPY.settingsIos : PERMISSION_COPY.settingsAndroid;
  const body = canAskAgain ? entry.denied : entry.blocked;
  return {
    title: entry.title,
    message: canAskAgain ? body : `${body}\n\n${hint}`,
  };
}

/**
 * Model OS permission state across the audit matrix.
 * Events: first_request, allow, deny, permanently_deny, revoke_from_settings, restart, retry_feature
 */
export function applyPermissionEvent(state, event) {
  const base = {
    status: state.status || 'undetermined',
    canAskAgain: state.canAskAgain !== false,
  };

  switch (event) {
    case 'first_request': {
      const showsOsSheet =
        base.status === 'undetermined'
        || (base.status === 'denied' && base.canAskAgain);
      return {
        ...base,
        lastEvent: event,
        prompted: showsOsSheet,
        showsOsSheet,
      };
    }
    case 'allow':
      return { status: 'granted', canAskAgain: true, lastEvent: event };
    case 'deny':
      return { status: 'denied', canAskAgain: true, lastEvent: event };
    case 'permanently_deny':
      return { status: 'blocked', canAskAgain: false, lastEvent: event };
    case 'revoke_from_settings':
      return { status: 'blocked', canAskAgain: false, lastEvent: event };
    case 'restart':
      // OS persists the grant/deny across process death
      return {
        status: base.status,
        canAskAgain: base.canAskAgain,
        lastEvent: event,
      };
    case 'retry_feature':
      return { ...base, lastEvent: event, retried: true };
    default:
      throw new Error(`Unknown permission event: ${event}`);
  }
}

export function appBehaviorFor(_feature, state) {
  const granted = state.status === 'granted';
  const blocked = state.status === 'blocked';
  const denied = state.status === 'denied';
  return {
    crashes: false,
    appUsable: true,
    featureAvailable: granted,
    showsExplanation: denied || blocked || (state.retried === true && !granted),
    offersOpenSettings: blocked,
    degradesSafely: !granted,
  };
}

export function runPermissionScenario(feature, events, initial = { status: 'undetermined', canAskAgain: true }) {
  let state = { ...initial };
  const log = [];
  for (const event of events) {
    state = applyPermissionEvent(state, event);
    log.push({
      event,
      status: state.status,
      canAskAgain: state.canAskAgain,
      ...appBehaviorFor(feature, state),
    });
  }
  return { state, log };
}

function extractArrayItems(source, key) {
  const re = new RegExp(`(?:^|[\\n,{])\\s*${key}:\\s*\\[([\\s\\S]*?)\\]`);
  const match = source.match(re);
  if (!match) return [];
  return [...match[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
}

export function validateAppConfigPermissions(source) {
  const errors = [];
  if (!source || typeof source !== 'string') {
    return { ok: false, errors: ['app config source missing'] };
  }

  const declared = extractArrayItems(source, 'permissions');
  const blocked = extractArrayItems(source, 'blockedPermissions');

  for (const perm of REQUIRED_ANDROID_PERMISSIONS) {
    if (!declared.includes(perm)) {
      errors.push(`android.permissions missing required ${perm}`);
    }
  }
  for (const perm of FORBIDDEN_ANDROID_PERMISSIONS) {
    if (declared.includes(perm)) {
      errors.push(`android.permissions must not declare unused ${perm}`);
    }
  }
  for (const extra of declared) {
    if (!REQUIRED_ANDROID_PERMISSIONS.includes(extra)) {
      errors.push(`android.permissions has undeclared extra ${extra} — do not add unused permissions`);
    }
  }
  for (const perm of BLOCKED_ANDROID_PERMISSIONS) {
    if (!blocked.includes(perm)) {
      errors.push(`android.blockedPermissions missing ${perm}`);
    }
  }

  for (const key of REQUIRED_IOS_USAGE_KEYS) {
    if (!source.includes(`${key}:`)) {
      errors.push(`ios.infoPlist missing ${key}`);
    }
  }
  for (const key of FORBIDDEN_IOS_USAGE_KEYS) {
    if (source.includes(key)) {
      errors.push(`ios.infoPlist must not declare unused ${key}`);
    }
  }

  if (!source.includes('expo-image-picker')) {
    errors.push('app.config must configure expo-image-picker plugin (usage strings, no extras)');
  }

  return { ok: errors.length === 0, errors };
}
