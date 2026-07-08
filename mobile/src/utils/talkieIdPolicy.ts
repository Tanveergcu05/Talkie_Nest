const TALKIE_ID_RE = /^[a-zA-Z0-9_-]{3,32}$/;
const MAX_LEN = 32;

export function sanitizeTalkieIdInput(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, MAX_LEN);
}

export function validateTalkieId(id: string): string | null {
  const trimmed = id.trim();
  if (!trimmed) return 'Please enter your Talkie ID.';
  if (trimmed.length < 3) return 'Talkie ID must be at least 3 characters.';
  if (trimmed.length > MAX_LEN) return 'Talkie ID can be at most 32 characters.';
  if (!TALKIE_ID_RE.test(trimmed)) {
    return 'Use only English letters, numbers, hyphen (-), or underscore (_).';
  }
  return null;
}
