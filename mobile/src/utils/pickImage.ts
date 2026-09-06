import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { requestCameraAccess, requestMediaLibraryAccess, throwIfDenied, isPermissionUnavailableError } from './permissionGate';

type PickOptions = {
  allowsEditing?: boolean;
  aspect?: [number, number];
  quality?: number;
  base64?: boolean;
};

function guessMime(nameOrUri: string, fallback = 'image/jpeg'): string {
  const lower = (nameOrUri || '').toLowerCase();
  if (lower.includes('.png') || lower.endsWith('png')) return 'image/png';
  if (lower.includes('.webp') || lower.endsWith('webp')) return 'image/webp';
  if (lower.includes('.gif') || lower.endsWith('gif')) return 'image/gif';
  return fallback;
}

function canceledResult(): ImagePicker.ImagePickerResult {
  return { canceled: true, assets: null };
}

async function pickViaDocumentsUi(
  options: PickOptions,
): Promise<ImagePicker.ImagePickerResult> {
  const picked = await File.pickFileAsync({ mimeTypes: ['image/*'] });
  if (picked.canceled || !picked.result) {
    return canceledResult();
  }

  const file = picked.result;
  const wantBase64 = options.base64 !== false;
  const base64 = wantBase64 ? await file.base64() : undefined;
  const mime = file.type || guessMime(file.name || file.uri);

  return {
    canceled: false,
    assets: [
      {
        uri: file.uri,
        width: 0,
        height: 0,
        base64,
        mimeType: mime,
        fileName: file.name,
      },
    ],
  };
}

/**
 * Open an image picker that works on broken OEM / Play Services devices (Infinix, etc.).
 *
 * On those phones Google Photo Picker / Photos Go shows "Something went wrong".
 * Android path uses ACTION_OPEN_DOCUMENT (Files / DocumentsUI) first.
 */
export async function launchGallerySafely(
  options: PickOptions = {},
): Promise<ImagePicker.ImagePickerResult> {
  if (Platform.OS === 'android') {
    try {
      return await pickViaDocumentsUi(options);
    } catch {
      // Fall through to legacy ImagePicker
    }

    const legacyOpts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      // Crop UI / Photo Picker often crashes via Play Services on Transsion devices
      allowsEditing: false,
      quality: options.quality ?? 0.7,
      base64: options.base64 ?? false,
      legacy: true,
    };

    try {
      const photos = await requestMediaLibraryAccess({ androidRuntime: true });
      throwIfDenied('photos', photos);
      return await ImagePicker.launchImageLibraryAsync(legacyOpts);
    } catch (err) {
      if (isPermissionUnavailableError(err)) throw err;
      throw err instanceof Error
        ? err
        : new Error('Could not open files. Try taking a new photo with the camera.');
    }
  }

  const photos = await requestMediaLibraryAccess();
  throwIfDenied('photos', photos);

  try {
    return await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: options.allowsEditing ?? false,
      aspect: options.aspect,
      quality: options.quality ?? 0.7,
      base64: options.base64 ?? false,
    });
  } catch (err) {
    throw err instanceof Error
      ? err
      : new Error('Could not open the photo library. Try taking a new photo.');
  }
}

/** Take a photo with the device camera (avoids gallery / Photos Go entirely). */
export async function launchCameraSafely(
  options: PickOptions = {},
): Promise<ImagePicker.ImagePickerResult> {
  const camera = await requestCameraAccess();
  throwIfDenied('camera', camera);

  try {
    return await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      // Avoid system crop on Android — broken on some OEMs
      allowsEditing: Platform.OS === 'ios' ? (options.allowsEditing ?? true) : false,
      aspect: options.aspect,
      quality: options.quality ?? 0.7,
      base64: options.base64 ?? false,
    });
  } catch (err) {
    throw err instanceof Error
      ? err
      : new Error('Could not open the camera. Try again.');
  }
}

/** Chat camera: photos always; video only when the OS camera UI can record audio. */
export async function launchChatMediaCamera(): Promise<ImagePicker.ImagePickerResult> {
  const camera = await requestCameraAccess();
  throwIfDenied('camera', camera);

  try {
    return await ImagePicker.launchCameraAsync({
      mediaTypes: ['images', 'videos'],
      allowsEditing: false,
      quality: 0.45,
      base64: true,
      videoMaxDuration: 30,
    });
  } catch (err) {
    throw err instanceof Error
      ? err
      : new Error('Could not open the camera. Try again.');
  }
}
