/** Max data-URI string length — aligned with mobile base64 uploads (~4 MB image, ~12 MB video). */
export const MEDIA_LIMITS = {
  imageMaxChars: 5_500_000,
  videoMaxChars: 16_500_000,
};

export function detectMediaKind(ref: string): 'image' | 'video' {
  if (ref.startsWith('data:video/')) return 'video';
  return 'image';
}

export function validateMediaRef(ref: string, expectedKind: 'image' | 'video'): void {
  const trimmed = ref.trim();
  if (!trimmed) throw new Error('Media required');
  if (!trimmed.startsWith('data:')) {
    throw new Error('Media must be uploaded as a data URI');
  }
  const kind = detectMediaKind(trimmed);
  if (kind !== expectedKind) {
    throw new Error(kind === 'video' ? 'Expected image media' : 'Expected video media');
  }
  const max = kind === 'video' ? MEDIA_LIMITS.videoMaxChars : MEDIA_LIMITS.imageMaxChars;
  if (trimmed.length > max) throw new Error('Media too large');
}
