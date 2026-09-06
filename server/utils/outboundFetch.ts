/** Shared timeout wrapper for Twilio, App Store, Expo Push, etc. */
export const OUTBOUND_TIMEOUT_MS = 12_000;

export async function outboundFetch(
  url: string,
  init: RequestInit = {},
  timeoutMs = OUTBOUND_TIMEOUT_MS,
): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onUserAbort = () => ctrl.abort();
  if (init.signal) {
    if (init.signal.aborted) ctrl.abort();
    else init.signal.addEventListener('abort', onUserAbort, { once: true });
  }

  const timedOut = new Promise<never>((_, reject) => {
    const onAbort = () => reject(new Error('Upstream request timed out'));
    if (ctrl.signal.aborted) {
      onAbort();
      return;
    }
    ctrl.signal.addEventListener('abort', onAbort, { once: true });
  });

  const fetchPromise = fetch(url, { ...init, signal: ctrl.signal });
  fetchPromise.catch(() => { /* timeout path handles abort */ });

  try {
    return await Promise.race([fetchPromise, timedOut]);
  } catch (err) {
    if (ctrl.signal.aborted) {
      throw new Error('Upstream request timed out');
    }
    throw err;
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', onUserAbort);
  }
}
