import * as FileSystem from 'expo-file-system';

export const MEDIA_LIMITS = {
  imageMaxBytes: 4 * 1024 * 1024,
  videoMaxBytes: 12 * 1024 * 1024,
  videoMaxDurationSec: 30,
  profileImageMaxBytes: 2 * 1024 * 1024,
} as const;

const IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const VIDEO_MIME = new Set(['video/mp4', 'video/quicktime', 'video/3gpp', 'video/3gp']);

function mimeFromUri(uri: string): string | null {
  const lower = uri.toLowerCase();
  if (lower.startsWith('data:')) {
    const match = /^data:([^;]+);/i.exec(uri);
    return match?.[1]?.toLowerCase() ?? null;
  }
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.3gp') || lower.endsWith('.3gpp')) return 'video/3gpp';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  return null;
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function getUriByteSize(uri: string): Promise<number> {
  if (uri.startsWith('data:')) {
    const base64 = uri.split(',')[1] ?? '';
    return Math.ceil((base64.length * 3) / 4);
  }
  const info = await FileSystem.getInfoAsync(uri, { size: true });
  if (!info.exists) throw new Error('Media file not found');
  return info.size ?? 0;
}

export async function validateChatImage(uri: string): Promise<void> {
  const mime = mimeFromUri(uri);
  if (!mime || !IMAGE_MIME.has(mime)) {
    throw new Error('Photos must be JPEG, PNG, or WebP.');
  }
  const size = await getUriByteSize(uri);
  if (size > MEDIA_LIMITS.imageMaxBytes) {
    throw new Error(`Photo is too large (max ${formatMb(MEDIA_LIMITS.imageMaxBytes)}).`);
  }
}

export async function validateChatVideo(
  uri: string,
  durationSec?: number | null,
): Promise<void> {
  const mime = mimeFromUri(uri);
  if (!mime || !VIDEO_MIME.has(mime)) {
    throw new Error('Videos must be MP4, MOV, or 3GP.');
  }
  if (durationSec != null && durationSec > MEDIA_LIMITS.videoMaxDurationSec) {
    throw new Error(`Video must be ${MEDIA_LIMITS.videoMaxDurationSec} seconds or shorter.`);
  }
  const size = await getUriByteSize(uri);
  if (size > MEDIA_LIMITS.videoMaxBytes) {
    throw new Error(`Video is too large (max ${formatMb(MEDIA_LIMITS.videoMaxBytes)}).`);
  }
}

export async function validateProfileImage(uri: string): Promise<void> {
  const mime = mimeFromUri(uri);
  if (!mime || !IMAGE_MIME.has(mime)) {
    throw new Error('Profile photo must be JPEG, PNG, or WebP.');
  }
  const size = await getUriByteSize(uri);
  if (size > MEDIA_LIMITS.profileImageMaxBytes) {
    throw new Error(`Profile photo is too large (max ${formatMb(MEDIA_LIMITS.profileImageMaxBytes)}).`);
  }
}

export async function videoUriToDataUri(uri: string): Promise<string> {
  if (uri.startsWith('data:')) return uri;
  const mime = mimeFromUri(uri) ?? 'video/mp4';
  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return `data:${mime};base64,${base64}`;
}
