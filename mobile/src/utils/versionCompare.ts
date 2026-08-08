/** Compare semver-like versions (1.0.0, 1.2.10). Returns -1 / 0 / 1. */
export function compareVersions(a: string, b: string): number {
  const pa = String(a || '0').split('.').map((n) => parseInt(n.replace(/[^\d]/g, ''), 10) || 0);
  const pb = String(b || '0').split('.').map((n) => parseInt(n.replace(/[^\d]/g, ''), 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

export function isVersionBelow(current: string, minimum: string): boolean {
  if (!minimum || minimum === '0.0.0') return false;
  return compareVersions(current, minimum) < 0;
}
