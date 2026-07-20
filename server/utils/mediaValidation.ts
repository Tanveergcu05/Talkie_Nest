/** Max data-URI string length — aligned with mobile base64 uploads (~4 MB image, ~12 MB video, ~5 MB audio). */
export const MEDIA_LIMITS = {
  imageMaxChars: 5_500_000,
  videoMaxChars: 16_500_000,
  audioMaxChars: 7_000_000,
};

export type MediaKind = 'image' | 'video' | 'audio';

export function detectMediaKind(ref: string): MediaKind {
  if (ref.startsWith('data:video/')) return 'video';
  if (ref.startsWith('data:audio/')) return 'audio';
  return 'image';
}

export function validateMediaRef(ref: string, expectedKind: MediaKind): void {
  const trimmed = ref.trim();
  if (!trimmed) throw new Error('Media required');
  if (!trimmed.startsWith('data:')) {
    throw new Error('Media must be uploaded as a data URI');
  }
  const kind = detectMediaKind(trimmed);
  if (kind !== expectedKind) {
    throw new Error(`Expected ${expectedKind} media`);
  }
  const max = kind === 'video'
    ? MEDIA_LIMITS.videoMaxChars
    : kind === 'audio'
      ? MEDIA_LIMITS.audioMaxChars
      : MEDIA_LIMITS.imageMaxChars;
  if (trimmed.length > max) throw new Error('Media too large');
}
