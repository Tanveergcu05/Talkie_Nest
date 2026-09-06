/**
 * TalkieNest password policy: 8–12 English letters + numbers, no symbols.
 * Shared by CI boot smoke and production smoke so they cannot drift.
 */
export function smokePassword(suffix) {
  const digits = String(suffix).replace(/\D/g, '').slice(-4).padStart(4, '0');
  return `Pass${digits}`;
}
