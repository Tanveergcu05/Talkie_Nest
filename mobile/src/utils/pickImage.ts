import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';

type PickOptions = {
  allowsEditing?: boolean;
  aspect?: [number, number];
  quality?: number;
  base64?: boolean;
};

/**
 * Longest side for picked photos. A 12 MP camera photo decodes to ~48 MB of bitmap
 * and a multi-MB base64 string, which crashes or stalls 2-3 GB RAM phones.
 * 1280 px is still sharp for avatars, chat photos and ID checks.
 */
export const PICKED_IMAGE_MAX_SIDE = 1280;
/** Quality the picker uses for its intermediate file before we resize. */
const PICKER_INTERMEDIATE_QUALITY = 0.9;
const MIN_OUTPUT_COMPRESS = 0.7;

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

/** Pick the resize box so the longest side becomes `maxSide` (never upscales). */
export function fitWithin(
  width: number,
  height: number,
  maxSide = PICKED_IMAGE_MAX_SIDE,
): { width: number } | { height: number } | null {
  if (!width || !height || Math.max(width, height) <= maxSide) return null;
  return width >= height ? { width: maxSide } : { height: maxSide };
}

async function readBase64(uri: string): Promise<string | undefined> {
  try {
    return await new File(uri).base64();
  } catch {
    return undefined;
  }
}

/**
 * Downscale and re-encode one picked image. Videos and GIFs pass through.
 * Any failure falls back to the original file so picking never breaks.
 */
async function shrinkAsset(
  asset: ImagePicker.ImagePickerAsset,
  wantBase64: boolean,
  compress: number,
): Promise<ImagePicker.ImagePickerAsset> {
  const mime = asset.mimeType || guessMime(asset.fileName || asset.uri);
  if (asset.type === 'video' || mime === 'image/gif') {
    if (wantBase64 && !asset.base64 && asset.type !== 'video') {
      return { ...asset, base64: await readBase64(asset.uri) };
    }
    return asset;
  }
  try {
    const ctx = ImageManipulator.manipulate(asset.uri);
    let ref = await ctx.renderAsync();
    const box = fitWithin(ref.width, ref.height);
    if (box) {
      ctx.resize(box);
      ref = await ctx.renderAsync();
    }
    const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress, base64: wantBase64 });
    return {
      ...asset,
      uri: out.uri,
      width: out.width,
      height: out.height,
      base64: out.base64 ?? undefined,
      mimeType: 'image/jpeg',
      fileSize: undefined,
    };
  } catch {
    if (wantBase64 && !asset.base64) {
      return { ...asset, base64: await readBase64(asset.uri) };
    }
    return asset;
  }
}

/** Resize every image in a picker result (exported for chat camera capture). */
export async function shrinkPickedImages(
  result: ImagePicker.ImagePickerResult,
  options: { base64?: boolean; quality?: number } = {},
): Promise<ImagePicker.ImagePickerResult> {
  if (result.canceled || !result.assets?.length) return result;
  const compress = Math.max(options.quality ?? 0, MIN_OUTPUT_COMPRESS);
  const assets = await Promise.all(
    result.assets.map((a) => shrinkAsset(a, options.base64 ?? false, compress)),
  );
  return { ...result, assets };
}

async function pickViaDocumentsUi(): Promise<ImagePicker.ImagePickerResult> {
  const picked = await File.pickFileAsync({ mimeTypes: ['image/*'] });
  if (picked.canceled || !picked.result) {
    return canceledResult();
  }

  const file = picked.result;
  const mime = file.type || guessMime(file.name || file.uri);

  // base64 is produced after resizing (see shrinkPickedImages), not from the full-size file.
  return {
    canceled: false,
    assets: [
      {
        uri: file.uri,
        width: 0,
        height: 0,
        mimeType: mime,
        fileName: file.name,
      },
    ],
  };
}

async function launchGalleryRaw(options: PickOptions): Promise<ImagePicker.ImagePickerResult> {
  if (Platform.OS === 'android') {
    try {
      return await pickViaDocumentsUi();
    } catch {
      // Fall through to legacy ImagePicker
    }

    const legacyOpts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      // Crop UI / Photo Picker often crashes via Play Services on Transsion devices
      allowsEditing: false,
      quality: PICKER_INTERMEDIATE_QUALITY,
      base64: false,
      legacy: true,
    };

    try {
      return await ImagePicker.launchImageLibraryAsync(legacyOpts);
    } catch (err) {
      throw err instanceof Error
        ? err
        : new Error('Could not open files. Try taking a new photo with the camera.');
    }
  }

  return ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: options.allowsEditing ?? false,
    aspect: options.aspect,
    quality: PICKER_INTERMEDIATE_QUALITY,
    base64: false,
  });
}

/**
 * Open an image picker that works on broken OEM / Play Services devices (Infinix, etc.).
 *
 * On those phones Google Photo Picker / Photos Go shows "Something went wrong".
 * Android path uses ACTION_OPEN_DOCUMENT (Files / DocumentsUI) first.
 * The picked photo is downscaled to PICKED_IMAGE_MAX_SIDE before it is returned.
 */
export async function launchGallerySafely(
  options: PickOptions = {},
): Promise<ImagePicker.ImagePickerResult> {
  const raw = await launchGalleryRaw(options);
  return shrinkPickedImages(raw, { base64: options.base64 ?? false, quality: options.quality });
}

/** Take a photo with the device camera (avoids gallery / Photos Go entirely). */
export async function launchCameraSafely(
  options: PickOptions = {},
): Promise<ImagePicker.ImagePickerResult> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    throw new Error('Allow camera access to take a photo.');
  }

  const raw = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    // Avoid system crop on Android — broken on some OEMs
    allowsEditing: Platform.OS === 'ios' ? (options.allowsEditing ?? true) : false,
    aspect: options.aspect,
    quality: PICKER_INTERMEDIATE_QUALITY,
    base64: false,
  });
  return shrinkPickedImages(raw, { base64: options.base64 ?? false, quality: options.quality });
}
