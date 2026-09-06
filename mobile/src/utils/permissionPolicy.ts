/** User-facing permission copy. Keep in sync with scripts/permissionPolicy.mjs. */

export const PERMISSION_FEATURES = ['camera', 'photos', 'microphone', 'notifications'] as const;
export type PermissionFeature = (typeof PERMISSION_FEATURES)[number];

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
} as const;

export function blockedPermissionCopy(
  feature: PermissionFeature,
  opts: { canAskAgain: boolean; platform: 'ios' | 'android' },
): { title: string; message: string } {
  const entry = PERMISSION_COPY[feature];
  const hint = opts.platform === 'ios' ? PERMISSION_COPY.settingsIos : PERMISSION_COPY.settingsAndroid;
  const body = opts.canAskAgain ? entry.denied : entry.blocked;
  return {
    title: entry.title,
    message: opts.canAskAgain ? body : `${body}\n\n${hint}`,
  };
}

export class PermissionUnavailableError extends Error {
  readonly feature: PermissionFeature;
  readonly canAskAgain: boolean;
  readonly title: string;

  constructor(
    feature: PermissionFeature,
    opts: { canAskAgain: boolean; platform: 'ios' | 'android' },
  ) {
    const copy = blockedPermissionCopy(feature, opts);
    super(copy.message);
    this.name = 'PermissionUnavailableError';
    this.feature = feature;
    this.canAskAgain = opts.canAskAgain;
    this.title = copy.title;
  }
}

export function isPermissionUnavailableError(err: unknown): err is PermissionUnavailableError {
  return err instanceof PermissionUnavailableError;
}
