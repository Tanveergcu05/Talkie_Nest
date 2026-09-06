import { Alert, Linking, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import {
  PermissionUnavailableError,
  blockedPermissionCopy,
  isPermissionUnavailableError,
  type PermissionFeature,
} from './permissionPolicy';

export type AccessResult = {
  granted: boolean;
  canAskAgain: boolean;
  status: 'granted' | 'denied' | 'undetermined';
};

function platform(): 'ios' | 'android' {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}

function fromExpo(perm: {
  granted?: boolean;
  canAskAgain?: boolean;
  status?: string;
}): AccessResult {
  const granted = !!perm.granted;
  const status: AccessResult['status'] =
    granted ? 'granted' : perm.status === 'undetermined' ? 'undetermined' : 'denied';
  return {
    granted,
    canAskAgain: perm.canAskAgain !== false,
    status,
  };
}

export async function openAppSettings(): Promise<void> {
  try {
    await Linking.openSettings();
  } catch {
    // Settings may be unavailable in simulators — never crash
  }
}

async function requestExpoAccess(
  get: () => Promise<{ granted: boolean; canAskAgain?: boolean; status?: string }>,
  request: () => Promise<{ granted: boolean; canAskAgain?: boolean; status?: string }>,
): Promise<AccessResult> {
  try {
    const existing = fromExpo(await get());
    if (existing.granted) return existing;
    if (!existing.canAskAgain) return existing;
    return fromExpo(await request());
  } catch {
    return { granted: false, canAskAgain: true, status: 'denied' };
  }
}

export async function requestCameraAccess(): Promise<AccessResult> {
  return requestExpoAccess(
    () => ImagePicker.getCameraPermissionsAsync(),
    () => ImagePicker.requestCameraPermissionsAsync(),
  );
}

export async function requestMediaLibraryAccess(
  opts?: { androidRuntime?: boolean },
): Promise<AccessResult> {
  if (Platform.OS === 'android' && !opts?.androidRuntime) {
    // DocumentsUI / Photo Picker does not need broad READ_MEDIA_* at runtime.
    return { granted: true, canAskAgain: true, status: 'granted' };
  }
  return requestExpoAccess(
    () => ImagePicker.getMediaLibraryPermissionsAsync(),
    () => ImagePicker.requestMediaLibraryPermissionsAsync(),
  );
}

export async function getNotificationAccess(): Promise<AccessResult> {
  try {
    return fromExpo(await Notifications.getPermissionsAsync());
  } catch {
    return { granted: false, canAskAgain: true, status: 'denied' };
  }
}

/** Request only when the user opts in (Explore toggle). Never prompt from a silent path. */
export async function requestNotificationAccess(): Promise<AccessResult> {
  return requestExpoAccess(
    () => Notifications.getPermissionsAsync(),
    () => Notifications.requestPermissionsAsync(),
  );
}

export function throwIfDenied(feature: PermissionFeature, access: AccessResult): void {
  if (access.granted) return;
  throw new PermissionUnavailableError(feature, {
    canAskAgain: access.canAskAgain,
    platform: platform(),
  });
}

export type PermissionDialogFields = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm?: () => void;
};

export function permissionDialogFields(
  feature: PermissionFeature,
  access: AccessResult,
): PermissionDialogFields {
  const copy = blockedPermissionCopy(feature, {
    canAskAgain: access.canAskAgain,
    platform: platform(),
  });
  if (access.canAskAgain) {
    return { title: copy.title, message: copy.message, confirmLabel: 'OK' };
  }
  return {
    title: copy.title,
    message: copy.message,
    confirmLabel: 'Open Settings',
    cancelLabel: 'Not now',
    onConfirm: () => { void openAppSettings(); },
  };
}

export function permissionDialogFromError(err: PermissionUnavailableError): PermissionDialogFields {
  if (err.canAskAgain) {
    return { title: err.title, message: err.message, confirmLabel: 'OK' };
  }
  return {
    title: err.title,
    message: err.message,
    confirmLabel: 'Open Settings',
    cancelLabel: 'Not now',
    onConfirm: () => { void openAppSettings(); },
  };
}

/** Fallback when the screen has no AppDialog (verification). */
export function alertPermissionUnavailable(err: unknown): void {
  if (!isPermissionUnavailableError(err)) return;
  const fields = permissionDialogFromError(err);
  const buttons = fields.cancelLabel
    ? [
        { text: fields.cancelLabel, style: 'cancel' as const },
        { text: fields.confirmLabel, onPress: fields.onConfirm },
      ]
    : [{ text: fields.confirmLabel }];
  Alert.alert(fields.title, fields.message, buttons);
}

export { PermissionUnavailableError, isPermissionUnavailableError };
