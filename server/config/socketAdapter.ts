export type SocketRedisAdapterMode = 'auto' | 'on' | 'off';

/** Parse SOCKET_REDIS_ADAPTER env (auto | on/off | true/false). */
export function parseSocketRedisAdapterMode(raw?: string): SocketRedisAdapterMode {
  const value = (raw || 'auto').trim().toLowerCase();
  if (value === 'true' || value === 'on' || value === '1' || value === 'yes') return 'on';
  if (value === 'false' || value === 'off' || value === '0' || value === 'no') return 'off';
  return 'auto';
}

export function shouldEnableSocketRedisAdapter(options: {
  mode: SocketRedisAdapterMode;
  useMemoryStore: boolean;
}): boolean {
  if (options.mode === 'off') return false;
  if (options.useMemoryStore) return false;
  return true;
}
