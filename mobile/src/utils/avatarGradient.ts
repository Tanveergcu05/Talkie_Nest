/**
 * Deterministic avatar gradient from a user id (report P2-15).
 * Same id -> same colours on every screen and every phone; no network, no randomness.
 * All pairs keep white initials >= 3:1 (large bold text) so the letter stays readable.
 */
export const AVATAR_GRADIENTS: ReadonlyArray<readonly [string, string]> = [
  ['#f43f5e', '#be123c'], // rose (brand)
  ['#ea580c', '#c2410c'], // orange
  ['#b45309', '#92400e'], // amber
  ['#059669', '#047857'], // emerald
  ['#0d9488', '#0f766e'], // teal
  ['#0284c7', '#0369a1'], // sky
  ['#6366f1', '#4338ca'], // indigo
  ['#8b5cf6', '#6d28d9'], // violet
  ['#c026d3', '#a21caf'], // fuchsia
  ['#db2777', '#be185d'], // pink
];

/** FNV-1a 32-bit — tiny, fast, and stable across JS engines (Hermes / JSC). */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function avatarGradient(id: string | null | undefined): readonly [string, string] {
  const key = (id ?? '').trim().toLowerCase();
  if (!key) return AVATAR_GRADIENTS[0];
  return AVATAR_GRADIENTS[hashString(key) % AVATAR_GRADIENTS.length];
}

/** First letter for an avatar, '?' when the name is empty. */
export function avatarInitial(name: string | null | undefined): string {
  const c = (name ?? '').trim().charAt(0);
  return c ? c.toUpperCase() : '?';
}
