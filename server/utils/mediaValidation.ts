/** Max data-URI string length — aligned with mobile base64 uploads (~4 MB image, ~12 MB video, ~5 MB audio). */
export const MEDIA_LIMITS = {
  imageMaxChars: 5_500_000,
  videoMaxChars: 16_500_000,
  audioMaxChars: 7_000_000,
};

export type MediaKind = 'image' | 'video' | 'audio';

const ALLOWED_MIME: Record<MediaKind, readonly string[]> = {
  image: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'],
  video: ['video/mp4', 'video/quicktime', 'video/webm'],
  audio: ['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/webm', 'audio/wav', 'audio/x-m4a', 'audio/m4a'],
};

export function parseDataUriMime(ref: string): string | null {
  const match = /^data:([^;,]+)/i.exec(ref.trim());
  return match ? match[1].toLowerCase() : null;
}

export function detectMediaKind(ref: string): MediaKind | null {
  const mime = parseDataUriMime(ref);
  if (!mime) return null;
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('image/')) return 'image';
  return null;
}

export function validateMediaRef(ref: string, expectedKind: MediaKind): void {
  const trimmed = ref.trim();
  if (!trimmed) throw new Error('Media required');
  if (!trimmed.startsWith('data:')) {
    throw new Error('Media must be uploaded as a data URI');
  }
  const mime = parseDataUriMime(trimmed);
  const kind = detectMediaKind(trimmed);
  if (kind !== expectedKind) {
    throw new Error(`Expected ${expectedKind} media`);
  }
  if (!mime || !ALLOWED_MIME[expectedKind].includes(mime)) {
    throw new Error(`Unsupported ${expectedKind} type`);
  }
  const max = kind === 'video'
    ? MEDIA_LIMITS.videoMaxChars
    : kind === 'audio'
      ? MEDIA_LIMITS.audioMaxChars
      : MEDIA_LIMITS.imageMaxChars;
  if (trimmed.length > max) throw new Error('Media too large');
}
