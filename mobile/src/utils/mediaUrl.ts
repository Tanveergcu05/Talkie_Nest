import { getApiBaseUrl } from '../config';

/**
 * The server sends "/media/<name>" for photos and videos. The address in front is added only when
 * showing them, so saved chats keep working if the server moves.
 */
export function mediaUrl(ref: string): string;
export function mediaUrl(ref?: string | null): string | undefined;
export function mediaUrl(ref?: string | null): string | undefined {
  if (!ref) return undefined;
  return ref.startsWith('/media/') ? getApiBaseUrl() + ref : ref;
}

/** True for a message or reply whose text is a photo or video, not words. */
export function isMediaRef(text: string): boolean {
  return text.startsWith('/media/') || text.startsWith('data:');
}
