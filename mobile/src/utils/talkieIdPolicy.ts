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

/** 3 Talkie ID ideas from the display name (stable for a given name). */
export function suggestTalkieIds(fullName: string): string[] {
  const parts = fullName
    .trim()
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .split(/\s+/)
    .map((p) => p.replace(/[^a-zA-Z0-9_-]/g, ''))
    .filter(Boolean);

  if (parts.length === 0) return [];

  const first = parts[0];
  const last = parts[parts.length - 1];
  const joined = parts.join('');
  const underscored = parts.join('_');

  // Deterministic digits from name so chips don't flicker while typing
  const n = (joined.length * 7 + first.length * 13) % 90;
  const d2 = String(10 + n);

  const out: string[] = [];
  const push = (raw: string) => {
    const id = sanitizeTalkieIdInput(raw);
    if (id.length >= 3 && !out.includes(id)) out.push(id);
  };

  push(joined.length >= 3 ? joined : `${first}Nest`);
  push(parts.length > 1 ? underscored : `${first}_${d2}`);
  push(parts.length > 1 ? `${first}${last}${d2}` : `${first}${d2}`);
  push(`${first}_TN`);
  push(`TN_${joined}`.slice(0, MAX_LEN));

  return out.slice(0, 3);
}
