import * as FileSystem from 'expo-file-system/legacy';

export const MEDIA_LIMITS = {
  imageMaxBytes: 4 * 1024 * 1024,
  videoMaxBytes: 12 * 1024 * 1024,
  videoMaxDurationSec: 30,
  audioMaxBytes: 5 * 1024 * 1024,
  audioMaxDurationSec: 60,
  audioMinDurationSec: 1,
  profileImageMaxBytes: 2 * 1024 * 1024,
} as const;

const IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const VIDEO_MIME = new Set(['video/mp4', 'video/quicktime', 'video/3gpp', 'video/3gp']);
const AUDIO_MIME = new Set([
  'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac',
  'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/webm', 'audio/3gpp',
]);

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
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.aac')) return 'audio/aac';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.webm')) return 'audio/webm';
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
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) throw new Error('Media file not found');
  return typeof info.size === 'number' ? info.size : 0;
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

export async function validateChatAudio(
  uri: string,
  durationSec?: number | null,
): Promise<void> {
  const mime = mimeFromUri(uri);
  if (!mime || !AUDIO_MIME.has(mime)) {
    throw new Error('Audio must be M4A, AAC, MP3, or WAV.');
  }
  if (durationSec != null && durationSec < MEDIA_LIMITS.audioMinDurationSec) {
    throw new Error('Audio is too short.');
  }
  if (durationSec != null && durationSec > MEDIA_LIMITS.audioMaxDurationSec) {
    throw new Error(`Audio must be ${MEDIA_LIMITS.audioMaxDurationSec} seconds or shorter.`);
  }
  const size = await getUriByteSize(uri);
  if (size > MEDIA_LIMITS.audioMaxBytes) {
    throw new Error(`Audio is too large (max ${formatMb(MEDIA_LIMITS.audioMaxBytes)}).`);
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
