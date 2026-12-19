/**
 * Best-effort haptic feedback.
 *
 * expo-haptics is a native module. It is loaded lazily inside try/catch so an
 * older dev/production build without the module (or web) never crashes; the
 * calls simply become no-ops. Each call is fire-and-forget.
 */
import { Platform } from 'react-native';

type HapticsModule = typeof import('expo-haptics');

let mod: HapticsModule | null | undefined;

function load(): HapticsModule | null {
  if (mod !== undefined) return mod;
  if (Platform.OS === 'web') {
    mod = null;
    return mod;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-haptics') as HapticsModule;
  } catch {
    mod = null;
  }
  return mod;
}

function run(fn: (h: HapticsModule) => Promise<void>) {
  const h = load();
  if (!h) return;
  try {
    fn(h).catch(() => {});
  } catch {
    // native module missing in this build
  }
}

/** Light tap: message sent, timer warning ticks. */
export function hapticLight() {
  run((h) => h.impactAsync(h.ImpactFeedbackStyle.Light));
}

/** Success pattern: match found. */
export function hapticSuccess() {
  run((h) => h.notificationAsync(h.NotificationFeedbackType.Success));
}

/** Warning pattern: timer is about to run out. */
export function hapticWarning() {
  run((h) => h.notificationAsync(h.NotificationFeedbackType.Warning));
}
