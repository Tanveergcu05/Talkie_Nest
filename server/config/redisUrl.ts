/**
 * Build a Redis connection URL that includes REDIS_PASSWORD when the URL omits auth.
 * Prevents the common deploy trap: Redis started with --requirepass but app connects without credentials.
 */
export function resolveRedisUrl(rawUrl: string, password?: string): string {
  const url = (rawUrl || 'redis://localhost:6379').trim();
  const pwd = (password || '').trim();
  if (!pwd) return url;

  // Already has credentials in URL (redis://:pass@host or redis://user:pass@host)
  if (/^redis:\/\/[^/]*@/i.test(url)) return url;

  try {
    const parsed = new URL(url);
    if (parsed.password) return url;
    parsed.password = pwd;
    return parsed.toString().replace(/\/$/, '') || parsed.toString();
  } catch {
    const hostPart = url.replace(/^redis:\/\//i, '');
    return `redis://:${encodeURIComponent(pwd)}@${hostPart}`;
  }
}

/** True when REDIS_PASSWORD is set but REDIS_URL has no auth segment. */
export function redisUrlNeedsPasswordInjection(rawUrl: string, password?: string): boolean {
  const pwd = (password || '').trim();
  if (!pwd) return false;
  return !/^redis:\/\/[^/]*@/i.test((rawUrl || '').trim());
}
